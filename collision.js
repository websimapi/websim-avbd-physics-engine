import { Vector3 } from './utils.js';
import { ContactConstraint } from './constraints.js';

export class SpatialHash {
    constructor(cellSize = 1.0) {
        this.cellSize = cellSize;
        this.table = new Map();
    }

    clear() {
        this.table.clear();
    }

    hashCoords(x, y, z) {
        const ix = Math.floor(x / this.cellSize);
        const iy = Math.floor(y / this.cellSize);
        const iz = Math.floor(z / this.cellSize);
        
        const p1 = 73856093;
        const p2 = 19349663;
        const p3 = 83492791;
        
        return ((ix * p1) ^ (iy * p2) ^ (iz * p3)) >>> 0;
    }

    insert(body) {
        const bounds = body.getBounds();
        const minCell = {
            x: Math.floor(bounds.min.x / this.cellSize),
            y: Math.floor(bounds.min.y / this.cellSize),
            z: Math.floor(bounds.min.z / this.cellSize)
        };
        const maxCell = {
            x: Math.floor(bounds.max.x / this.cellSize),
            y: Math.floor(bounds.max.y / this.cellSize),
            z: Math.floor(bounds.max.z / this.cellSize)
        };

        for (let x = minCell.x; x <= maxCell.x; x++) {
            for (let y = minCell.y; y <= maxCell.y; y++) {
                for (let z = minCell.z; z <= maxCell.z; z++) {
                    const hash = this.hashCoords(
                        x * this.cellSize,
                        y * this.cellSize,
                        z * this.cellSize
                    );
                    
                    if (!this.table.has(hash)) {
                        this.table.set(hash, []);
                    }
                    this.table.get(hash).push(body);
                }
            }
        }
    }

    query(body) {
        const bounds = body.getBounds();
        const results = new Set();
        
        const minCell = {
            x: Math.floor(bounds.min.x / this.cellSize),
            y: Math.floor(bounds.min.y / this.cellSize),
            z: Math.floor(bounds.min.z / this.cellSize)
        };
        const maxCell = {
            x: Math.floor(bounds.max.x / this.cellSize),
            y: Math.floor(bounds.max.y / this.cellSize),
            z: Math.floor(bounds.max.z / this.cellSize)
        };

        for (let x = minCell.x; x <= maxCell.x; x++) {
            for (let y = minCell.y; y <= maxCell.y; y++) {
                for (let z = minCell.z; z <= maxCell.z; z++) {
                    const hash = this.hashCoords(
                        x * this.cellSize,
                        y * this.cellSize,
                        z * this.cellSize
                    );
                    
                    const cell = this.table.get(hash);
                    if (cell) {
                        cell.forEach(other => {
                            if (other !== body) {
                                results.add(other);
                            }
                        });
                    }
                }
            }
        }
        
        return Array.from(results);
    }
}

export class CollisionDetector {
    constructor() {
        this.spatialHash = new SpatialHash(2.0);
    }

    detectCollisions(bodies) {
        const contacts = [];
        
        // Broad phase
        this.spatialHash.clear();
        bodies.forEach(body => this.spatialHash.insert(body));

        // Narrow phase
        for (let i = 0; i < bodies.length; i++) {
            const body1 = bodies[i];
            const potentialColliders = this.spatialHash.query(body1);
            
            for (const body2 of potentialColliders) {
                const bodyContacts = this.narrowPhase(body1, body2);
                contacts.push(...bodyContacts);
            }
            
            // Ground collision
            const groundContacts = this.checkGroundCollision(body1);
            contacts.push(...groundContacts);
        }

        return contacts;
    }

    narrowPhase(body1, body2) {
        const contacts = [];
        
        // Vertex-triangle collision
        for (const vertex of body1.vertices) {
            if (vertex.isStatic()) continue;
            
            for (const tri of body2.triangles) {
                const v0 = body2.vertices[tri[0]].position;
                const v1 = body2.vertices[tri[1]].position;
                const v2 = body2.vertices[tri[2]].position;
                
                const contact = this.vertexTriangleCollision(vertex, v0, v1, v2);
                if (contact) {
                    contacts.push(contact);
                }
            }
        }

        return contacts;
    }

    vertexTriangleCollision(vertex, v0, v1, v2) {
        const p = vertex.position;
        
        // Compute triangle normal
        const edge1 = Vector3.sub(v1, v0);
        const edge2 = Vector3.sub(v2, v0);
        const normal = edge1.cross(edge2).normalize();
        
        // Distance from point to plane
        const toPoint = Vector3.sub(p, v0);
        const distance = toPoint.dot(normal);
        
        // Check if point is close to plane
        const threshold = 0.1;
        if (Math.abs(distance) > threshold) return null;
        
        // Project point onto plane
        const projection = Vector3.sub(p, Vector3.multiply(normal, distance));
        
        // Check if projection is inside triangle using barycentric coordinates
        const v0ToProj = Vector3.sub(projection, v0);
        const d00 = edge1.dot(edge1);
        const d01 = edge1.dot(edge2);
        const d11 = edge2.dot(edge2);
        const d20 = v0ToProj.dot(edge1);
        const d21 = v0ToProj.dot(edge2);
        
        const denom = d00 * d11 - d01 * d01;
        if (Math.abs(denom) < 1e-6) return null;
        
        const v = (d11 * d20 - d01 * d21) / denom;
        const w = (d00 * d21 - d01 * d20) / denom;
        const u = 1.0 - v - w;
        
        // Check if inside triangle
        if (u >= -0.1 && v >= -0.1 && w >= -0.1) {
            // Only create contact if penetrating
            if (distance < 0) {
                return new ContactConstraint(
                    vertex,
                    projection,
                    normal,
                    Math.abs(distance),
                    0.5
                );
            }
        }
        
        return null;
    }

    checkGroundCollision(body) {
        const contacts = [];
        const groundY = 0;
        const groundNormal = new Vector3(0, 1, 0);
        
        for (const vertex of body.vertices) {
            if (vertex.isStatic()) continue;
            
            if (vertex.position.y < groundY + 0.1) {
                const penetration = groundY - vertex.position.y;
                const contactPoint = new Vector3(vertex.position.x, groundY, vertex.position.z);
                
                const contact = new ContactConstraint(
                    vertex,
                    contactPoint,
                    groundNormal,
                    penetration,
                    body.friction
                );
                
                contacts.push(contact);
            }
        }
        
        return contacts;
    }
}

