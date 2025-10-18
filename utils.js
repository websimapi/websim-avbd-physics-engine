// Vector3 utility class
export class Vector3 {
    constructor(x = 0, y = 0, z = 0) {
        this.x = x;
        this.y = y;
        this.z = z;
    }

    set(x, y, z) {
        this.x = x;
        this.y = y;
        this.z = z;
        return this;
    }

    copy(v) {
        this.x = v.x;
        this.y = v.y;
        this.z = v.z;
        return this;
    }

    clone() {
        return new Vector3(this.x, this.y, this.z);
    }

    add(v) {
        this.x += v.x;
        this.y += v.y;
        this.z += v.z;
        return this;
    }

    sub(v) {
        this.x -= v.x;
        this.y -= v.y;
        this.z -= v.z;
        return this;
    }

    multiply(scalar) {
        this.x *= scalar;
        this.y *= scalar;
        this.z *= scalar;
        return this;
    }

    divide(scalar) {
        if (scalar !== 0) {
            this.x /= scalar;
            this.y /= scalar;
            this.z /= scalar;
        }
        return this;
    }

    dot(v) {
        return this.x * v.x + this.y * v.y + this.z * v.z;
    }

    cross(v) {
        const x = this.y * v.z - this.z * v.y;
        const y = this.z * v.x - this.x * v.z;
        const z = this.x * v.y - this.y * v.x;
        return new Vector3(x, y, z);
    }

    length() {
        return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z);
    }

    lengthSquared() {
        return this.x * this.x + this.y * this.y + this.z * this.z;
    }

    normalize() {
        const len = this.length();
        if (len > 0) {
            this.divide(len);
        }
        return this;
    }

    distance(v) {
        const dx = this.x - v.x;
        const dy = this.y - v.y;
        const dz = this.z - v.z;
        return Math.sqrt(dx * dx + dy * dy + dz * dz);
    }

    distanceSquared(v) {
        const dx = this.x - v.x;
        const dy = this.y - v.y;
        const dz = this.z - v.z;
        return dx * dx + dy * dy + dz * dz;
    }

    static add(a, b) {
        return new Vector3(a.x + b.x, a.y + b.y, a.z + b.z);
    }

    static sub(a, b) {
        return new Vector3(a.x - b.x, a.y - b.y, a.z - b.z);
    }

    static multiply(v, scalar) {
        return new Vector3(v.x * scalar, v.y * scalar, v.z * scalar);
    }
}

// Vertex class - individual simulation particle
export class Vertex {
    constructor(x, y, z, mass = 1.0) {
        this.position = new Vector3(x, y, z);
        this.prevPosition = new Vector3(x, y, z);
        this.velocity = new Vector3();
        this.force = new Vector3();
        this.mass = mass;
        this.invMass = mass > 0 ? 1.0 / mass : 0;
        this.lagrangeMultiplier = 0;
    }

    applyForce(force) {
        this.force.add(force);
    }

    integrateVelocity(deltaTime) {
        if (this.invMass === 0) return;
        
        const acceleration = Vector3.multiply(this.force, this.invMass);
        this.velocity.add(Vector3.multiply(acceleration, deltaTime));
    }

    integratePosition(deltaTime) {
        if (this.invMass === 0) return;
        
        // Note: Position integration is now handled in PhysicsWorld.step()
        // This method is kept for compatibility but may not be used
        this.prevPosition.copy(this.position);
        this.position.add(Vector3.multiply(this.velocity, deltaTime));
    }

    resetForces() {
        this.force.set(0, 0, 0);
    }

    isStatic() {
        return this.invMass === 0;
    }
}