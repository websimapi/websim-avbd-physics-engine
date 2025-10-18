import { Vector3 } from './utils.js';
import { CollisionDetector } from './collision.js';

export class PhysicsWorld {
    constructor() {
        this.objects = [];
        this.gravity = new Vector3(0, -9.81, 0);
        this.deltaTime = 1 / 60;
        this.iterations = 20;
        this.damping = 0.01;
        this.penaltyParameter = 1e6;
        this.relaxationFactor = 1.0;
        this.collisionDetector = new CollisionDetector();
        this.running = true;
    }

    addObject(object) {
        this.objects.push(object);
    }

    removeObject(object) {
        const index = this.objects.indexOf(object);
        if (index !== -1) {
            this.objects.splice(index, 1);
        }
    }

    clear() {
        this.objects = [];
    }

    step() {
        if (!this.running) return { physicsTime: 0, constraintCount: 0 };
        
        const startTime = performance.now();
        
        // Step 1: Apply external forces (gravity)
        for (const body of this.objects) {
            body.applyGravity(this.gravity);
        }

        // Step 2: Semi-implicit Euler integration
        for (const body of this.objects) {
            for (const vertex of body.vertices) {
                vertex.integrateVelocity(this.deltaTime);
                vertex.integratePosition(this.deltaTime);
                vertex.resetForces();
            }
        }

        // Step 3: Broad and narrow phase collision detection
        const contactConstraints = this.collisionDetector.detectCollisions(this.objects);

        // Step 4: Gather all constraints (body + contact)
        const allConstraints = [];
        for (const body of this.objects) {
            allConstraints.push(...body.constraints);
        }
        allConstraints.push(...contactConstraints);

        // Step 5: AVBD Solver - Vertex Block Descent with augmented Lagrangian
        let maxResidual = Infinity;
        let iteration = 0;
        
        while (iteration < this.iterations) {
            maxResidual = 0;
            
            // Project each constraint with penalty parameter and relaxation
            for (const constraint of allConstraints) {
                const residual = constraint.project(
                    this.penaltyParameter,
                    this.relaxationFactor
                );
                maxResidual = Math.max(maxResidual, residual);
            }
            
            iteration++;
            
            // Early convergence termination
            if (maxResidual < 1e-4 && iteration >= 5) {
                break;
            }
        }

        // Step 6: Update velocities from position changes (implicit velocity update)
        for (const body of this.objects) {
            for (const vertex of body.vertices) {
                if (!vertex.isStatic()) {
                    // Compute velocity from position difference
                    vertex.velocity = Vector3.sub(vertex.position, vertex.prevPosition);
                    vertex.velocity.divide(this.deltaTime);
                    // Apply velocity damping
                    vertex.velocity.multiply(1 - this.damping);
                }
            }
            body.updateVertices();
        }

        // Step 7: Apply friction impulses at contact points
        for (const contact of contactConstraints) {
            contact.applyFriction(this.deltaTime);
        }

        const physicsTime = performance.now() - startTime;
        
        return {
            physicsTime,
            constraintCount: allConstraints.length,
            iterations: iteration,
            maxResidual
        };
    }

    setGravity(x, y, z) {
        this.gravity.set(x, y, z);
    }

    setIterations(count) {
        this.iterations = Math.max(5, Math.min(100, count));
    }

    togglePause() {
        this.running = !this.running;
        return this.running;
    }
}