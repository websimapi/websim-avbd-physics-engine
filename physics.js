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
        
        // Step 1: Apply external forces
        for (const body of this.objects) {
            body.applyGravity(this.gravity);
        }

        // Step 2: Integrate velocities and predict positions
        for (const body of this.objects) {
            for (const vertex of body.vertices) {
                vertex.integrateVelocity(this.deltaTime);
                vertex.integratePosition(this.deltaTime);
                vertex.resetForces();
            }
        }

        // Step 3: Detect collisions
        const contactConstraints = this.collisionDetector.detectCollisions(this.objects);

        // Step 4: Collect all constraints
        const allConstraints = [];
        for (const body of this.objects) {
            allConstraints.push(...body.constraints);
        }
        allConstraints.push(...contactConstraints);

        // Step 5: Solver iterations (Vertex Block Descent)
        let maxResidual = Infinity;
        let iteration = 0;
        
        while (iteration < this.iterations) {
            maxResidual = 0;
            
            for (const constraint of allConstraints) {
                const residual = constraint.project(
                    this.penaltyParameter,
                    this.relaxationFactor
                );
                maxResidual = Math.max(maxResidual, residual);
            }
            
            iteration++;
            
            // Early termination if converged
            if (maxResidual < 1e-4 && iteration >= 5) {
                break;
            }
        }

        // Step 6: Update velocities from position changes
        for (const body of this.objects) {
            for (const vertex of body.vertices) {
                if (!vertex.isStatic()) {
                    vertex.velocity = Vector3.sub(vertex.position, vertex.prevPosition);
                    vertex.velocity.divide(this.deltaTime);
                    vertex.velocity.multiply(1 - this.damping);
                }
            }
            body.updateVertices();
        }

        // Step 7: Apply friction at contacts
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

