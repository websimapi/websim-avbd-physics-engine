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
        this.minIterations = 5;
        this.convergenceTolerance = 1e-4;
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

        // Step 2: Explicit velocity integration from forces
        for (const body of this.objects) {
            for (const vertex of body.vertices) {
                if (!vertex.isStatic()) {
                    vertex.integrateVelocity(this.deltaTime);
                }
                vertex.resetForces();
            }
        }

        // Step 3: Position prediction (but don't commit yet - save previous position)
        for (const body of this.objects) {
            for (const vertex of body.vertices) {
                if (!vertex.isStatic()) {
                    vertex.prevPosition.copy(vertex.position);
                    vertex.position.add(Vector3.multiply(vertex.velocity, this.deltaTime));
                }
            }
        }

        // Step 4: Collision detection on predicted positions
        const contactConstraints = this.collisionDetector.detectCollisions(this.objects);

        // Step 5: Gather all constraints (body + contact)
        const allConstraints = [];
        for (const body of this.objects) {
            allConstraints.push(...body.constraints);
        }
        allConstraints.push(...contactConstraints);

        // Step 6: AVBD Solver - Vertex Block Descent with augmented Lagrangian
        let maxResidual = Infinity;
        let iteration = 0;
        
        while (iteration < this.iterations) {
            maxResidual = 0;
            
            // Project each constraint
            for (const constraint of allConstraints) {
                const residual = constraint.project(
                    this.penaltyParameter,
                    this.relaxationFactor
                );
                maxResidual = Math.max(maxResidual, residual);
            }
            
            iteration++;
            
            // Early convergence termination
            if (maxResidual < this.convergenceTolerance && iteration >= this.minIterations) {
                break;
            }
        }

        // Step 7: Update velocities from position changes (implicit velocity update)
        for (const body of this.objects) {
            for (const vertex of body.vertices) {
                if (!vertex.isStatic()) {
                    // Derive velocity from position difference
                    const positionDelta = Vector3.sub(vertex.position, vertex.prevPosition);
                    vertex.velocity = Vector3.multiply(positionDelta, 1.0 / this.deltaTime);
                    
                    // Apply velocity damping
                    vertex.velocity.multiply(1 - this.damping);
                }
            }
            body.updateVertices();
        }

        // Step 8: Apply friction impulses at contact points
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