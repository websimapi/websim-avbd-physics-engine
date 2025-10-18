import { Vector3 } from './utils.js';

export class Constraint {
    constructor(stiffness = 1e6) {
        this.stiffness = stiffness;
        this.compliance = stiffness === Infinity ? 0 : 1.0 / stiffness;
        this.lagrangeMultiplier = 0;
        this.enabled = true;
    }

    computeC() {
        return 0;
    }

    computeGradient() {
        return [];
    }

    project(penaltyParameter, relaxationFactor, epsilon = 1e-6) {
        if (!this.enabled) return 0;

        const C = this.computeC();
        const gradients = this.computeGradient();

        // Update Lagrange multiplier for AVBD augmented formulation
        if (this.stiffness === Infinity || this.compliance === 0) {
            // For hard constraints, accumulate the Lagrange multiplier
            this.lagrangeMultiplier += penaltyParameter * C;
            // Clamp multiplier for numerical stability
            const maxLambda = 1e8;
            this.lagrangeMultiplier = Math.max(-maxLambda, Math.min(maxLambda, this.lagrangeMultiplier));
        }

        // Compute denominator with compliance and mass terms
        let denominator = this.compliance;
        for (let i = 0; i < gradients.length; i++) {
            const { vertex, gradient } = gradients[i];
            if (vertex.invMass > 0) {
                denominator += gradient.lengthSquared() * vertex.invMass;
            }
        }

        if (denominator < epsilon) return Math.abs(C);

        // AVBD: Compute augmented constraint value
        const augmentedC = C + (this.compliance > 0 ? this.lagrangeMultiplier / penaltyParameter : 0);
        
        // Compute position correction magnitude
        const lambda = -relaxationFactor * augmentedC / denominator;

        // Apply position corrections to vertices
        for (let i = 0; i < gradients.length; i++) {
            const { vertex, gradient } = gradients[i];
            if (vertex.invMass > 0) {
                const delta = Vector3.multiply(gradient, lambda * vertex.invMass);
                vertex.position.add(delta);
            }
        }

        return Math.abs(C);
    }
}

export class DistanceConstraint extends Constraint {
    constructor(vertex1, vertex2, restLength = null, stiffness = 1e6) {
        super(stiffness);
        this.vertex1 = vertex1;
        this.vertex2 = vertex2;
        this.restLength = restLength !== null ? restLength : vertex1.position.distance(vertex2.position);
    }

    computeC() {
        const distance = this.vertex1.position.distance(this.vertex2.position);
        return distance - this.restLength;
    }

    computeGradient() {
        const diff = Vector3.sub(this.vertex1.position, this.vertex2.position);
        const distance = diff.length();
        
        if (distance < 1e-6) {
            return [];
        }

        const gradient = Vector3.multiply(diff, 1.0 / distance);
        
        return [
            { vertex: this.vertex1, gradient: gradient.clone() },
            { vertex: this.vertex2, gradient: Vector3.multiply(gradient, -1) }
        ];
    }
}

export class ContactConstraint extends Constraint {
    constructor(vertex, contactPoint, contactNormal, penetrationDepth, friction = 0.5) {
        super(Infinity); // Hard constraint
        this.vertex = vertex;
        this.contactPoint = contactPoint.clone();
        this.contactNormal = contactNormal.clone().normalize();
        this.penetrationDepth = penetrationDepth;
        this.friction = friction;
        this.thickness = 0.01;
    }

    computeC() {
        const diff = Vector3.sub(this.vertex.position, this.contactPoint);
        const distance = diff.dot(this.contactNormal);
        return Math.min(distance - this.thickness, 0);
    }

    computeGradient() {
        return [
            { vertex: this.vertex, gradient: this.contactNormal.clone() }
        ];
    }

    applyFriction(deltaTime) {
        if (this.vertex.invMass === 0 || this.friction === 0) return;

        // Compute tangential velocity
        const normalVelocity = Vector3.multiply(this.contactNormal, this.vertex.velocity.dot(this.contactNormal));
        const tangentVelocity = Vector3.sub(this.vertex.velocity, normalVelocity);
        
        const tangentSpeed = tangentVelocity.length();
        if (tangentSpeed < 1e-6) return;

        // Apply friction impulse
        const frictionImpulse = Math.min(this.friction * Math.abs(this.penetrationDepth) / deltaTime, tangentSpeed);
        const frictionDir = tangentVelocity.clone().normalize();
        this.vertex.velocity.sub(Vector3.multiply(frictionDir, frictionImpulse));
    }
}

export class VolumeConstraint extends Constraint {
    constructor(vertices, restVolume = null, pressure = 1.0) {
        super(1e5);
        this.vertices = vertices;
        this.pressure = pressure;
        
        if (restVolume === null) {
            this.restVolume = this.computeVolume();
        } else {
            this.restVolume = restVolume;
        }
    }

    computeVolume() {
        // Simplified volume computation for tetrahedral mesh
        if (this.vertices.length < 4) return 0;
        
        let volume = 0;
        const p0 = this.vertices[0].position;
        
        for (let i = 1; i < this.vertices.length - 2; i++) {
            const p1 = this.vertices[i].position;
            const p2 = this.vertices[i + 1].position;
            const p3 = this.vertices[i + 2].position;
            
            const v1 = Vector3.sub(p1, p0);
            const v2 = Vector3.sub(p2, p0);
            const v3 = Vector3.sub(p3, p0);
            
            volume += v1.cross(v2).dot(v3) / 6.0;
        }
        
        return Math.abs(volume);
    }

    computeC() {
        const currentVolume = this.computeVolume();
        return (currentVolume - this.restVolume) * this.pressure;
    }

    computeGradient() {
        // Simplified gradient computation
        const gradients = [];
        const epsilon = 1e-4;
        
        for (let i = 0; i < this.vertices.length; i++) {
            const vertex = this.vertices[i];
            const originalPos = vertex.position.clone();
            const grad = new Vector3();
            
            // Numerical gradient
            for (let axis = 0; axis < 3; axis++) {
                vertex.position[['x', 'y', 'z'][axis]] += epsilon;
                const vPlus = this.computeVolume();
                vertex.position[['x', 'y', 'z'][axis]] -= 2 * epsilon;
                const vMinus = this.computeVolume();
                vertex.position.copy(originalPos);
                
                grad[['x', 'y', 'z'][axis]] = (vPlus - vMinus) / (2 * epsilon) * this.pressure;
            }
            
            gradients.push({ vertex, gradient: grad });
        }
        
        return gradients;
    }
}