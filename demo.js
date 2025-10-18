import * as THREE from 'three';
import { Vector3, Vertex } from './utils.js';
import { RigidBody } from './rigidBody.js';
import { PhysicsWorld } from './physics.js';
import { DistanceConstraint } from './constraints.js';

class Demo {
    constructor() {
        this.initThree();
        this.initPhysics();
        this.initUI();
        this.createScene('boxes');
        this.animate();
    }

    initThree() {
        // Scene
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x0a0a0a);
        this.scene.fog = new THREE.Fog(0x0a0a0a, 10, 50);

        // Camera
        this.camera = new THREE.PerspectiveCamera(
            60,
            window.innerWidth / window.innerHeight,
            0.1,
            1000
        );
        this.camera.position.set(0, 5, 15);
        this.camera.lookAt(0, 0, 0);

        // Renderer
        this.canvas = document.getElementById('canvas');
        this.renderer = new THREE.WebGLRenderer({ 
            canvas: this.canvas,
            antialias: true 
        });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

        // Lights
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
        this.scene.add(ambientLight);

        const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
        dirLight.position.set(10, 20, 10);
        dirLight.castShadow = true;
        dirLight.shadow.camera.left = -20;
        dirLight.shadow.camera.right = 20;
        dirLight.shadow.camera.top = 20;
        dirLight.shadow.camera.bottom = -20;
        dirLight.shadow.mapSize.width = 2048;
        dirLight.shadow.mapSize.height = 2048;
        this.scene.add(dirLight);

        // Ground
        const groundGeometry = new THREE.PlaneGeometry(40, 40);
        const groundMaterial = new THREE.MeshStandardMaterial({ 
            color: 0x1a1a1a,
            roughness: 0.8,
            metalness: 0.2
        });
        this.ground = new THREE.Mesh(groundGeometry, groundMaterial);
        this.ground.rotation.x = -Math.PI / 2;
        this.ground.receiveShadow = true;
        this.scene.add(this.ground);

        // Grid helper
        const gridHelper = new THREE.GridHelper(40, 40, 0x333333, 0x222222);
        this.scene.add(gridHelper);

        // Controls
        this.mouse = { x: 0, y: 0, down: false };
        this.targetRotation = { x: 0, y: 0 };
        this.currentRotation = { x: 0.3, y: 0 };
        this.lastTouch = null;

        this.canvas.addEventListener('mousedown', () => this.mouse.down = true);
        this.canvas.addEventListener('mouseup', () => this.mouse.down = false);
        this.canvas.addEventListener('mousemove', (e) => this.onMouseMove(e));
        
        this.canvas.addEventListener('touchstart', (e) => {
            e.preventDefault();
            this.mouse.down = true;
            this.lastTouch = null;
        }, { passive: false });
        
        this.canvas.addEventListener('touchend', (e) => {
            e.preventDefault();
            this.mouse.down = false;
            this.lastTouch = null;
        }, { passive: false });
        
        this.canvas.addEventListener('touchmove', (e) => {
            e.preventDefault();
            this.onTouchMove(e);
        }, { passive: false });
        
        this.canvas.addEventListener('click', (e) => this.onCanvasClick(e));
        this.canvas.addEventListener('touchend', (e) => {
            if (e.changedTouches.length > 0) {
                this.onTouchEnd(e);
            }
        }, { passive: false });

        window.addEventListener('resize', () => this.onResize());
    }

    initPhysics() {
        this.physicsWorld = new PhysicsWorld();
        this.meshMap = new Map();
    }

    initUI() {
        // Scene selector
        document.getElementById('sceneSelect').addEventListener('change', (e) => {
            this.createScene(e.target.value);
        });

        // Iterations slider
        const iterSlider = document.getElementById('iterations');
        const iterValue = document.getElementById('iterValue');
        iterSlider.addEventListener('input', (e) => {
            const value = parseInt(e.target.value);
            iterValue.textContent = value;
            this.physicsWorld.setIterations(value);
        });

        // Gravity slider
        const gravSlider = document.getElementById('gravity');
        const gravValue = document.getElementById('gravValue');
        gravSlider.addEventListener('input', (e) => {
            const value = parseFloat(e.target.value);
            gravValue.textContent = value.toFixed(2);
            this.physicsWorld.setGravity(0, value, 0);
        });

        // Reset button
        document.getElementById('resetBtn').addEventListener('click', () => {
            const scene = document.getElementById('sceneSelect').value;
            this.createScene(scene);
        });

        // Toggle physics button
        document.getElementById('togglePhysics').addEventListener('click', () => {
            const running = this.physicsWorld.togglePause();
            document.getElementById('togglePhysics').textContent = running ? 'Pause' : 'Resume';
        });

        // FPS counter
        this.frameCount = 0;
        this.lastTime = performance.now();
    }

    createScene(sceneName) {
        // Clear existing scene
        this.physicsWorld.clear();
        this.meshMap.forEach(mesh => this.scene.remove(mesh));
        this.meshMap.clear();

        switch (sceneName) {
            case 'boxes':
                this.createBoxesScene();
                break;
            case 'rope':
                this.createRopeScene();
                break;
            case 'cloth':
                this.createClothScene();
                break;
            case 'rubberbands':
                this.createRubberBandsScene();
                break;
            case 'stack':
                this.createStackScene();
                break;
        }
    }

    createBoxesScene() {
        // Create falling boxes
        for (let i = 0; i < 5; i++) {
            const body = RigidBody.createBox(
                new Vector3(
                    (Math.random() - 0.5) * 4,
                    5 + i * 2,
                    (Math.random() - 0.5) * 4
                ),
                new Vector3(0.8, 0.8, 0.8),
                1.0
            );
            this.addPhysicsBody(body, 0x4a9eff);
        }
    }

    createRopeScene() {
        // Create hanging rope
        const rope = RigidBody.createRope(
            new Vector3(0, 8, 0),
            new Vector3(0, 2, 0),
            20,
            0.05
        );
        this.addPhysicsBody(rope, 0xff6b6b, true);
    }

    createClothScene() {
        // Create cloth grid
        const segments = 15;
        const size = 6;
        const vertices = [];
        
        for (let y = 0; y <= segments; y++) {
            for (let x = 0; x <= segments; x++) {
                const posX = (x / segments - 0.5) * size;
                const posY = 8;
                const posZ = (y / segments - 0.5) * size;
                const mass = (y === 0 && (x === 0 || x === segments)) ? 0 : 0.1;
                vertices.push(new Vertex(posX, posY, posZ, mass));
            }
        }
        
        const triangles = [];
        for (let y = 0; y < segments; y++) {
            for (let x = 0; x < segments; x++) {
                const i = y * (segments + 1) + x;
                triangles.push([i, i + 1, i + segments + 1]);
                triangles.push([i + 1, i + segments + 2, i + segments + 1]);
            }
        }
        
        const cloth = new RigidBody(vertices, triangles, false);
        cloth.constraints = [];
        
        // Structural constraints
        for (let y = 0; y <= segments; y++) {
            for (let x = 0; x <= segments; x++) {
                const i = y * (segments + 1) + x;
                if (x < segments) {
                    cloth.constraints.push(new DistanceConstraint(
                        vertices[i],
                        vertices[i + 1],
                        null,
                        1e4
                    ));
                }
                if (y < segments) {
                    cloth.constraints.push(new DistanceConstraint(
                        vertices[i],
                        vertices[i + segments + 1],
                        null,
                        1e4
                    ));
                }
            }
        }
        
        this.addPhysicsBody(cloth, 0x51cf66, true);
    }

    createRubberBandsScene() {
        // Create multiple rubber band rings
        for (let i = 0; i < 10; i++) {
            const segments = 12;
            const radius = 0.5;
            const vertices = [];
            
            const centerX = (Math.random() - 0.5) * 6;
            const centerY = 8 + i * 1.5;
            const centerZ = (Math.random() - 0.5) * 6;
            
            for (let j = 0; j < segments; j++) {
                const angle = (j / segments) * Math.PI * 2;
                const x = centerX + Math.cos(angle) * radius;
                const y = centerY;
                const z = centerZ + Math.sin(angle) * radius;
                vertices.push(new Vertex(x, y, z, 0.05));
            }
            
            const band = new RigidBody(vertices, [], false);
            band.constraints = [];
            
            // Create circular constraints
            for (let j = 0; j < segments; j++) {
                const next = (j + 1) % segments;
                band.constraints.push(new DistanceConstraint(
                    vertices[j],
                    vertices[next],
                    null,
                    1e5
                ));
            }
            
            this.addPhysicsBody(band, 0xffd43b, true);
        }
    }

    createStackScene() {
        // Create stable stack of boxes
        for (let i = 0; i < 4; i++) {
            const body = RigidBody.createBox(
                new Vector3(0, 0.5 + i * 1, 0),
                new Vector3(1, 1, 1),
                1.0
            );
            this.addPhysicsBody(body, 0xff6b6b);
        }
    }

    addPhysicsBody(body, color, isLine = false) {
        this.physicsWorld.addObject(body);
        
        let mesh;
        if (isLine) {
            // Create line geometry
            const geometry = new THREE.BufferGeometry();
            const positions = new Float32Array(body.vertices.length * 3);
            body.vertices.forEach((v, i) => {
                positions[i * 3] = v.position.x;
                positions[i * 3 + 1] = v.position.y;
                positions[i * 3 + 2] = v.position.z;
            });
            geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
            
            const material = new THREE.LineBasicMaterial({ 
                color: color,
                linewidth: 2
            });
            mesh = new THREE.LineLoop(geometry, material);
        } else {
            // Create mesh geometry
            const geometry = new THREE.BufferGeometry();
            const positions = new Float32Array(body.vertices.length * 3);
            const indices = [];
            
            body.vertices.forEach((v, i) => {
                positions[i * 3] = v.position.x;
                positions[i * 3 + 1] = v.position.y;
                positions[i * 3 + 2] = v.position.z;
            });
            
            body.triangles.forEach(tri => {
                indices.push(tri[0], tri[1], tri[2]);
            });
            
            geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
            geometry.setIndex(indices);
            geometry.computeVertexNormals();
            
            const material = new THREE.MeshStandardMaterial({ 
                color: color,
                roughness: 0.7,
                metalness: 0.3,
                side: THREE.DoubleSide
            });
            mesh = new THREE.Mesh(geometry, material);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
        }
        
        this.scene.add(mesh);
        this.meshMap.set(body, mesh);
    }

    onMouseMove(e) {
        if (this.mouse.down) {
            this.targetRotation.y += e.movementX * 0.005;
            this.targetRotation.x += e.movementY * 0.005;
            this.targetRotation.x = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, this.targetRotation.x));
        }
    }

    onTouchMove(e) {
        if (e.touches.length > 0 && this.mouse.down) {
            const touch = e.touches[0];
            if (this.lastTouch) {
                const dx = touch.clientX - this.lastTouch.x;
                const dy = touch.clientY - this.lastTouch.y;
                this.targetRotation.y += dx * 0.005;
                this.targetRotation.x += dy * 0.005;
                this.targetRotation.x = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, this.targetRotation.x));
            }
            this.lastTouch = { x: touch.clientX, y: touch.clientY };
        }
    }

    onTouchEnd(e) {
        // Spawn box on tap (if no drag occurred)
        const touch = e.changedTouches[0];
        const rect = this.canvas.getBoundingClientRect();
        const x = ((touch.clientX - rect.left) / rect.width) * 2 - 1;
        const y = -((touch.clientY - rect.top) / rect.height) * 2 + 1;
        
        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(new THREE.Vector2(x, y), this.camera);
        
        const spawnPos = this.camera.position.clone().add(
            raycaster.ray.direction.multiplyScalar(5)
        );
        
        const body = RigidBody.createBox(
            new Vector3(spawnPos.x, spawnPos.y, spawnPos.z),
            new Vector3(0.5, 0.5, 0.5),
            1.0
        );
        
        this.addPhysicsBody(body, 0x4a9eff);
    }

    onCanvasClick(e) {
        // Spawn box at click location
        const rect = this.canvas.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        
        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(new THREE.Vector2(x, y), this.camera);
        
        const spawnPos = this.camera.position.clone().add(
            raycaster.ray.direction.multiplyScalar(5)
        );
        
        const body = RigidBody.createBox(
            new Vector3(spawnPos.x, spawnPos.y, spawnPos.z),
            new Vector3(0.5, 0.5, 0.5),
            1.0
        );
        
        this.addPhysicsBody(body, 0x4a9eff);
    }

    onResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }

    updateStats(stats) {
        // Update FPS
        this.frameCount++;
        const now = performance.now();
        if (now - this.lastTime >= 1000) {
            document.getElementById('fps').textContent = this.frameCount;
            this.frameCount = 0;
            this.lastTime = now;
        }
        
        // Update physics stats
        document.getElementById('physicsTime').textContent = stats.physicsTime.toFixed(2);
        document.getElementById('objectCount').textContent = this.physicsWorld.objects.length;
        document.getElementById('constraintCount').textContent = stats.constraintCount;
    }

    animate() {
        requestAnimationFrame(() => this.animate());
        
        // Update physics
        const stats = this.physicsWorld.step();
        
        // Update meshes
        this.meshMap.forEach((mesh, body) => {
            const positions = mesh.geometry.attributes.position.array;
            body.vertices.forEach((vertex, i) => {
                positions[i * 3] = vertex.position.x;
                positions[i * 3 + 1] = vertex.position.y;
                positions[i * 3 + 2] = vertex.position.z;
            });
            mesh.geometry.attributes.position.needsUpdate = true;
            if (mesh.geometry.index) {
                mesh.geometry.computeVertexNormals();
            }
        });
        
        // Smooth camera rotation
        this.currentRotation.x += (this.targetRotation.x - this.currentRotation.x) * 0.1;
        this.currentRotation.y += (this.targetRotation.y - this.currentRotation.y) * 0.1;
        
        const distance = 15;
        this.camera.position.x = Math.sin(this.currentRotation.y) * Math.cos(this.currentRotation.x) * distance;
        this.camera.position.y = Math.sin(this.currentRotation.x) * distance + 5;
        this.camera.position.z = Math.cos(this.currentRotation.y) * Math.cos(this.currentRotation.x) * distance;
        this.camera.lookAt(0, 3, 0);
        
        // Update stats
        this.updateStats(stats);
        
        // Render
        this.renderer.render(this.scene, this.camera);
    }
}

// Initialize demo
new Demo();