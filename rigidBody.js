import { Vector3, Vertex } from './utils.js';
import { DistanceConstraint } from './constraints.js';

export class RigidBody {
    constructor(vertices, triangles, isStatic = false) {
        this.vertices = vertices;
        this.triangles = triangles;
        this.isStatic = isStatic;
        this.constraints = [];
        this.restitution = 0.3;
        this.friction = 0.6;
        
        this.computeEdges();
        this.createDistanceConstraints();
        this.computeCenterOfMass();
    }

    computeEdges() {
        const edgeSet = new Set();
        this.edges = [];
        
        for (const tri of this.triangles) {
            const pairs = [
                [tri[0], tri[1]],
                [tri[1], tri[2]],
                [tri[2], tri[0]]
            ];
            
            for (const [a, b] of pairs) {
                const key = a < b ? `${a}-${b}` : `${b}-${a}`;
                if (!edgeSet.has(key)) {
                    edgeSet.add(key);
                    this.edges.push([a, b]);
                }
            }
        }
    }

    createDistanceConstraints() {
        // Create constraints for all edges to maintain rigidity
        for (const [i, j] of this.edges) {
            const constraint = new DistanceConstraint(
                this.vertices[i],
                this.vertices[j],
                null,
                Infinity // Rigid constraint
            );
            this.constraints.push(constraint);
        }
    }

    computeCenterOfMass() {
        this.centerOfMass = new Vector3();
        let totalMass = 0;
        
        for (const vertex of this.vertices) {
            if (!vertex.isStatic()) {
                this.centerOfMass.add(Vector3.multiply(vertex.position, vertex.mass));
                totalMass += vertex.mass;
            }
        }
        
        if (totalMass > 0) {
            this.centerOfMass.divide(totalMass);
        }
    }

    applyGravity(gravity) {
        for (const vertex of this.vertices) {
            if (!vertex.isStatic()) {
                vertex.applyForce(Vector3.multiply(gravity, vertex.mass));
            }
        }
    }

    updateVertices() {
        for (const vertex of this.vertices) {
            if (!vertex.isStatic()) {
                // Vertices are updated in physics world
            }
        }
        this.computeCenterOfMass();
    }

    getBounds() {
        const min = new Vector3(Infinity, Infinity, Infinity);
        const max = new Vector3(-Infinity, -Infinity, -Infinity);
        
        for (const vertex of this.vertices) {
            const pos = vertex.position;
            min.x = Math.min(min.x, pos.x);
            min.y = Math.min(min.y, pos.y);
            min.z = Math.min(min.z, pos.z);
            max.x = Math.max(max.x, pos.x);
            max.y = Math.max(max.y, pos.y);
            max.z = Math.max(max.z, pos.z);
        }
        
        return { min, max };
    }

    static createBox(center, size, mass = 1.0, isStatic = false) {
        const hx = size.x / 2;
        const hy = size.y / 2;
        const hz = size.z / 2;
        
        const vertices = [
            new Vertex(center.x - hx, center.y - hy, center.z - hz, mass),
            new Vertex(center.x + hx, center.y - hy, center.z - hz, mass),
            new Vertex(center.x + hx, center.y + hy, center.z - hz, mass),
            new Vertex(center.x - hx, center.y + hy, center.z - hz, mass),
            new Vertex(center.x - hx, center.y - hy, center.z + hz, mass),
            new Vertex(center.x + hx, center.y - hy, center.z + hz, mass),
            new Vertex(center.x + hx, center.y + hy, center.z + hz, mass),
            new Vertex(center.x - hx, center.y + hy, center.z + hz, mass)
        ];
        
        if (isStatic) {
            vertices.forEach(v => v.invMass = 0);
        }
        
        const triangles = [
            [0, 1, 2], [0, 2, 3], // Front
            [4, 6, 5], [4, 7, 6], // Back
            [0, 4, 5], [0, 5, 1], // Bottom
            [2, 6, 7], [2, 7, 3], // Top
            [0, 3, 7], [0, 7, 4], // Left
            [1, 5, 6], [1, 6, 2]  // Right
        ];
        
        return new RigidBody(vertices, triangles, isStatic);
    }

    static createRope(start, end, segments, mass = 0.1) {
        const vertices = [];
        const triangles = [];
        
        for (let i = 0; i <= segments; i++) {
            const t = i / segments;
            const pos = Vector3.add(
                Vector3.multiply(start, 1 - t),
                Vector3.multiply(end, t)
            );
            
            const vertexMass = i === 0 ? 0 : mass; // First vertex is fixed
            vertices.push(new Vertex(pos.x, pos.y, pos.z, vertexMass));
        }
        
        const body = new RigidBody(vertices, triangles, false);
        
        // Override constraints with soft rope constraints
        body.constraints = [];
        const restLength = start.distance(end) / segments;
        for (let i = 0; i < segments; i++) {
            const constraint = new DistanceConstraint(
                vertices[i],
                vertices[i + 1],
                restLength,
                1e5 // Soft constraint for rope
            );
            body.constraints.push(constraint);
        }
        
        return body;
    }
}

