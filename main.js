import * as THREE from 'three';
import { OrbitControls } from 'https://cdn.jsdelivr.net/npm/three@0.181.0/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'https://cdn.jsdelivr.net/npm/three@0.150.1/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'https://cdn.jsdelivr.net/npm/three@0.150.1/examples/jsm/postprocessing/RenderPass.js';
import { BokehPass } from 'https://cdn.jsdelivr.net/npm/three@0.150.1/examples/jsm/postprocessing/BokehPass.js';
import GUI from 'lil-gui';

// -------------------- CONFIGURACIÓN DE ESCENA --------------------
const N = 100;
const noise = new Noise(Math.random());
const params = {
  minCuradores: N * 0.05,
  maxCuradores: N * 0.15,
  maxCuradoresLimit: N * 0.5,
  propagationInterval: 2000,
  propagationProbability: 0.2,
  cureProbability: 1,
  curadorConversionProbability: 0.2,
  curadorCooldown: 5,
  infectedRepulsion: 0.5,
  attractionForce: 2,
  maxForceIncrement: 0.05,
  frictionBase: 0.55,
  frictionHigh: 0.45,
  maxGraphRadius: 10,
  maxCenteringForce: 0.05
};


// -------------------- ESCENA THREE.JS --------------------
const scene = new THREE.Scene();
const threeCamera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
const renderer = new THREE.WebGLRenderer({ precision: 'mediump' });
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

// Postprocesamiento
const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, threeCamera);
composer.addPass(renderPass);
const bokehPass = new BokehPass(scene, threeCamera, {
  focus: 0.5,
  aperture: 0.025,
  maxblur: 0.18,
  width: window.innerWidth,
  height: window.innerHeight
});
composer.addPass(bokehPass);

// Controles
const controls = new OrbitControls(threeCamera, renderer.domElement);
threeCamera.position.set(20, 20, 40);
controls.target.set(0, 0, 0);
controls.update();

// -------------------- NODOS Y CONEXIONES --------------------
const nodes = [];
const edges = [];
let curadores = [];
const sphereGeometry = new THREE.SphereGeometry(0.3, 8, 8);

// Crear nodos
for (let i = 1; i <= N; i++) {
  const node = {
    id: i,
    position: new THREE.Vector3((Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20),
    infected: false,
    velocity: new THREE.Vector3()
  };
  const color = new THREE.Color(getRandomNodeColor());
  node.baseColor = color.clone();
  const material = new THREE.MeshBasicMaterial({ color });
  node.mesh = new THREE.Mesh(sphereGeometry, material);
  node.mesh.position.copy(node.position);
  scene.add(node.mesh);
  nodes.push(node);
}

// -------------------- MEDIA PIPE HANDS --------------------
const videoElement = document.createElement('video');
videoElement.style.display = 'none';
document.body.appendChild(videoElement);

const hands = new Hands({
  locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
});

hands.setOptions({
  maxNumHands: 2,
  modelComplexity: 1,
  minDetectionConfidence: 0.5,
  minTrackingConfidence: 0.5
});

let isHandDetected = false;

// Declarar fuera de hands.onResults
let targetZoom = 30; // valor inicial

hands.onResults((results) => {
  isHandDetected = !!results.multiHandLandmarks && results.multiHandLandmarks.length > 0;

  if (results.multiHandLandmarks.length > 0) {
    const landmarks = results.multiHandLandmarks[0];
    const thumb = landmarks[4];
    const index = landmarks[8];
    const pinchDistance = Math.sqrt(
      Math.pow(thumb.x - index.x, 2) +
      Math.pow(thumb.y - index.y, 2)
    );
  }
  if (results.multiHandLandmarks.length === 2) {
    const hand1 = results.multiHandLandmarks[0][0];
    const hand2 = results.multiHandLandmarks[1][0];
    const distance = Math.sqrt(
      Math.pow(hand1.x - hand2.x, 2) +
      Math.pow(hand1.y - hand2.y, 2)
    );

    params.propagationProbability = Math.min(1, 1 - distance);
    console.log('Distancia entre manos:', distance, 'Probabilidad:', params.propagationProbability);

    // Cambiar color de nodos según propagación
    const intensity = Math.floor(params.propagationProbability * 255);
    nodes.forEach(node => {
      if (node.mesh && node.mesh.material) {
        node.mesh.material.color.setRGB(intensity / 255, 0, 0); // más rojo = más contagio
      }
    });
  }
});

const mpCamera = new Camera(videoElement, {
  onFrame: async () => {
    await hands.send({ image: videoElement });
  },
  width: 640,
  height: 480
});
mpCamera.start();

// -------------------- ANIMACIÓN --------------------
function animate(time) {
  requestAnimationFrame(animate);

  // Ajustar parámetros según detección de mano
// Declarar la variable global antes de la función
let lastHandState = false;

function animate(time) {
  requestAnimationFrame(animate);

  // Solo actualiza colores cuando el estado cambia
  if (isHandDetected !== lastHandState) {
    if (isHandDetected) {
      console.log('Manos detectadas: ACTIVADO');
      params.propagationProbability = 0.9;
      params.cureProbability = 0.05;
      params.infectedRepulsion = 0.1;

      // Infectar todos los nodos y ponerlos rojos
      nodes.forEach(node => {
        if (node.mesh && node.mesh.material) {
          node.infected = true;
          node.mesh.material.color.set(0xff0000); // rojo
        }
      });
    } else {
      console.log('Manos detectadas: DESACTIVADO');
      params.propagationProbability = 0.2;
      params.cureProbability = 1;
      params.infectedRepulsion = 0.5;

      // Restaurar colores originales
      nodes.forEach(node => {
        if (node.mesh && node.mesh.material) {
          node.infected = false;
          node.mesh.material.color.copy(node.baseColor);
        }
      });
    }
    lastHandState = isHandDetected; // Actualiza el estado
  }

  // Mantener la lógica original
  applyForces();
  updateLinks();
  controls.update();
  composer.render(scene, threeCamera);
}

  applyForces();
  updateLinks();
  controls.update();
  composer.render(scene, threeCamera);
}
animate();
 
function applyForces() {
  const baseRepulsion = 0.01;
  const infectedRepulsion = params.infectedRepulsion;
  const attractionForce = params.attractionForce;
  const maxForce = 2;
  const maxForceIncrement = params.maxForceIncrement;   // límite de incremento por paso para suavidad
  const minDistance = 5;
  const frictionBase = params.frictionBase;
  const frictionHigh = params.frictionHigh; 			// mayor fricción si la velocidad es alta
  const maxRadius = params.maxGraphRadius || 50;        // radio máximo permitido para el grafo
  const maxCenteringForce = params.maxCenteringForce || 0.05; // fuerza centrípeta máxima

  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      let nodeA = nodes[i];
      let nodeB = nodes[j];
      let dir = new THREE.Vector3().subVectors(nodeA.position, nodeB.position);
      let dist = dir.length();
      if (dist > 0) {
        let repulsionA = nodeA.infected ? infectedRepulsion : baseRepulsion;
        let repulsionB = nodeB.infected ? infectedRepulsion : baseRepulsion;
        let repulsion = (repulsionA + repulsionB) / 2;

        let forceMag = 0;
        if (dist < minDistance) {
          forceMag = repulsion * (minDistance - dist);
        } else {
          forceMag = repulsion / (dist * dist);
        }
        forceMag = Math.min(forceMag, maxForce);

        dir.normalize();

        // Limitar incremento de velocidad para suavidad
        let incrementA = dir.clone().multiplyScalar(forceMag);
        if (incrementA.length() > maxForceIncrement) {
          incrementA.setLength(maxForceIncrement);
        }
        let incrementB = dir.clone().multiplyScalar(-forceMag);
        if (incrementB.length() > maxForceIncrement) {
          incrementB.setLength(maxForceIncrement);
        }

        nodeA.velocity.add(incrementA);
        nodeB.velocity.add(incrementB);
      }
    }
  }

  edges.forEach(edge => {
    let sourceNode = nodes.find(n => n.id === edge.source);
    let targetNode = nodes.find(n => n.id === edge.target);
    let dir = new THREE.Vector3().subVectors(targetNode.position, sourceNode.position);
    let dist = dir.length();
    let forceMag = attractionForce * (dist * dist);
    forceMag = Math.min(forceMag, maxForce);
    dir.normalize();

    let incrementS = dir.clone().multiplyScalar(forceMag);
    if (incrementS.length() > maxForceIncrement) incrementS.setLength(maxForceIncrement);
    let incrementT = dir.clone().multiplyScalar(-forceMag);
    if (incrementT.length() > maxForceIncrement) incrementT.setLength(maxForceIncrement);

    sourceNode.velocity.add(incrementS);
    targetNode.velocity.add(incrementT);
  });

  nodes.forEach(node => {
    // Fuerza centrípeta para mantener el nodo dentro de la esfera de radio maxRadius
    const toCenter = node.position.clone().negate(); // vector hacia el origen
    const distToCenter = node.position.length();

    if (distToCenter > maxRadius) {
      let excess = distToCenter - maxRadius;
      let centeringForceMag = Math.min(excess * 0.1, maxCenteringForce); // fuerza proporcional al exceso
      toCenter.normalize().multiplyScalar(centeringForceMag);
      node.velocity.add(toCenter);
    }

    // Amortiguar la velocidad con fricción adaptativa
    const vLength = node.velocity.length();
    if (vLength > 0.1) {
      node.velocity.multiplyScalar(frictionHigh);
    } else {
      node.velocity.multiplyScalar(frictionBase);
    }

    // Actualizar posición suavemente con lerp
    const newPos = node.position.clone().add(node.velocity);
    node.position.lerp(newPos, 0.5);
  });
}

// Propagar cura: los nuevos curadores tienen cooldown antes de ser activos
function propagateCure() {
  let newCures = [];
  let newCuradores = [];

  curadores.forEach(curador => {
    edges.forEach(edge => {
      if (edge.source === curador.id || edge.target === curador.id) {
        let neighborId = (edge.source === curador.id) ? edge.target : edge.source;
        let neighbor = nodes.find(n => n.id === neighborId);
        if (neighbor.infected && Math.random() < params.cureProbability) {
          // Solo cura una vez por ciclo
          if (!newCures.includes(neighbor)) {
            newCures.push(neighbor);

            // Nueva conversión a curador con cooldown
            if (Math.random() < (params.curadorConversionProbability || 0.1)) {
              neighbor.curadorActiveCycles = params.curadorCooldown || 5; // Ejemplo: 5 ciclos antes de ser curador activo
              if (!curadores.includes(neighbor)) newCuradores.push(neighbor);
            }
          }
        }
      }
    });
  });

  newCures.forEach(node => {
    node.infected = false;
    node.mesh.material.color.copy(node.baseColor);
  });

  // Limitar crecimiento de curadores, pero solo entran los activos
  if (curadores.length < params.maxCuradores) {
    const spaceLeft = params.maxCuradores - curadores.length;
    curadores = curadores.concat(newCuradores.slice(0, spaceLeft));
  }
}

	// En animación, decrementa cooldown de curadores y filtra los activos
	curadores.forEach(node => {
		if (node.curadorActiveCycles > 0) node.curadorActiveCycles--;
});

function maintainMinCuradores() {
	// Si hay menos curadores activos que el mínimo
	while (curadores.length < params.minCuradores) {
		// Buscar candidato limpio que no esté infectado ni curador
		const candidates = nodes.filter(n => !n.infected && !curadores.includes(n));
		if (candidates.length === 0) break; // no hay candidatos

		const candidate = candidates[Math.floor(Math.random() * candidates.length)];
		candidate.curadorActiveCycles = params.curadorCooldown || 5;
		curadores.push(candidate);

		// Marcar su color de curador si quieres
		candidate.mesh.material.color.set(0x0077ff); // azul para curador (ejemplo)
	}
}
//Infectar un nodo
function infectNode(node) {
	if (node.mesh && node.mesh.material) {
		node.mesh.material.color.set(0x664444); // rojo para infectado
		node.infected = true;
	}
}
function updateLinks() {
  const removalProbability = 0.1;
  const creationProbability = 0.05;
  const maxDistanceNewLink = 5;

  // Define máximo total de aristas según N, por ejemplo tiene sentido 3*N (promedio 3 conexiones por nodo)
  const maxTotalEdges = Math.floor(N * 3);

  const nodeMap = new Map(nodes.map(n => [n.id, n]));
  const hasEdge = new Set(edges.map(e => `${Math.min(e.source, e.target)}_${Math.max(e.source, e.target)}`));

  const edgesToRemove = [];

  // Romper vínculos
  for (let i = edges.length -1; i >= 0; i--) {
    const edge = edges[i];
    const sourceNode = nodeMap.get(edge.source);
    const targetNode = nodeMap.get(edge.target);

    if ((sourceNode.infected !== targetNode.infected) && Math.random() < removalProbability) {
      edgesToRemove.push(i);
    }
  }

  // Eliminar marcados
  for (let k = edgesToRemove.length - 1; k >= 0; k--) {
    const idx = edgesToRemove[k];
    const edge = edges[idx];
    scene.remove(edge.line);
    hasEdge.delete(`${Math.min(edge.source, edge.target)}_${Math.max(edge.source, edge.target)}`);
    edges.splice(idx, 1);
  }

  // Limitar cantidad máxima de nuevas conexiones creadas en esta actualización
  const maxNewEdgesPerCycle = 50; 
  let newEdgesCreated = 0;

  // Crear vínculos nuevos
  for (let i = 0; i < nodes.length && newEdgesCreated < maxNewEdgesPerCycle && edges.length < maxTotalEdges; i++) {
    const nodeA = nodes[i];
    if (nodeA.infected) continue;

    for (let j = i + 1; j < nodes.length && newEdgesCreated < maxNewEdgesPerCycle && edges.length < maxTotalEdges; j++) {
      const nodeB = nodes[j];
      if (nodeB.infected) continue;

      const key = `${Math.min(nodeA.id, nodeB.id)}_${Math.max(nodeA.id, nodeB.id)}`;
      if (hasEdge.has(key)) continue;

      const dist = nodeA.position.distanceTo(nodeB.position);

      if (dist < maxDistanceNewLink && Math.random() < creationProbability) {
        const material = new THREE.LineBasicMaterial({ color: getEdgeColor() });
        const points = [nodeA.position.clone(), nodeB.position.clone()];
        const geometry = new THREE.BufferGeometry().setFromPoints(points);
        const line = new THREE.Line(geometry, material);
        scene.add(line);

        edges.push({ source: nodeA.id, target: nodeB.id, line });
        hasEdge.add(key);

        newEdgesCreated++;
      }
    }
  }
}

//Colores agradables para nodos
function getRandomNodeColor() {
	// Usar un tono aleatorio pero saturación 60-80% y luminosidad 50-70%
	const hue = 180 + Math.random() * 30; // 0 a 30 grados en la rueda de color
	const saturation = 30 + Math.random() * 20;
	const lightness = 70 + Math.random() * 20;
	return `hsl(${hue}, ${saturation}%, ${lightness}%)`;
}

//Colores agradables para aristas
function getEdgeColor() {
	const baseHue = 210; // azul grisáceo
	const saturation = 10 + Math.random() * 20;
	const lightness = 60 + Math.random() * 15;
	return new THREE.Color(`hsl(${baseHue}, ${saturation}%, ${lightness}%)`);
}

//Actualizar colores de aristas
function updateEdgeColors() {
  edges.forEach(edge => {
    let sourceNode = nodes.find(n => n.id === edge.source);
    let targetNode = nodes.find(n => n.id === edge.target);

    // Clonar colores de los nodos
    const colorSource = sourceNode.mesh.material.color.clone();
    const colorTarget = targetNode.mesh.material.color.clone();

    // Mezclar colores 50%-50%
    const mixedColor = colorSource.lerp(colorTarget, 0.5);

    // Actualizar color del material de la línea
    edge.line.material.color.copy(mixedColor);
  });
}

//Los nodos curadores cambian con el tiempo
function updateMaxCuradores(time) {
  if (time - lastChangeTime > curadoresChangeInterval) {
    // Generar el siguiente valor cercano al anterior
    const maxStep = 10; // salto máximo permitido (positivo o negativo)

    // Propuesta de nuevo valor con salto controlado
    let nextMax = params.maxCuradores + (Math.floor(Math.random() * (2 * maxStep + 1)) - maxStep);

    // Restringir dentro del rango permitido
    if (nextMax < params.minCuradores) nextMax = params.minCuradores;
    if (nextMax > params.maxCuradoresLimit) nextMax = params.maxCuradoresLimit;

    params.maxCuradores = nextMax;
	

    console.log('Nuevo maxCuradores:', params.maxCuradores);
    lastChangeTime = time;
  }
}

//Movimiento orgánico
function applyOrganicMovement() {
  nodes.forEach((node, i) => {
    let time = performance.now() * 0.001;
    let nx = noise.perlin3(node.position.x * 0.1, node.position.y * 0.1, time);
    let ny = noise.perlin3(node.position.y * 0.1, node.position.z * 0.1, time);
    let nz = noise.perlin3(node.position.z * 0.1, node.position.x * 0.1, time);

    let organicForce = new THREE.Vector3(nx, ny, nz).multiplyScalar(0.3);

    node.velocity.add(organicForce);
  });
}

//PROPIEDADES DEL FONDO
function createRadialGradientTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  
  const gradient = ctx.createRadialGradient(size/2, size/5, size/20, size/2, size/2, size/2);
  gradient.addColorStop(1, '#000000');     // borde negro
  gradient.addColorStop(0, '#222222');     // zona central (color oscuro)

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  return new THREE.CanvasTexture(canvas);
}

scene.background = createRadialGradientTexture();

function animateParticles(time) {
  const elapsed = time * 0.001;
  const positions = particleSystem.geometry.attributes.position.array;

  for (let i = 0; i < particleCount; i++) {
    positions[i * 3 + 1] = basePositions[i * 3 + 1] + Math.sin(elapsed + i) * 0.1; // ligera oscilación vertical
    positions[i * 3] = basePositions[i * 3] + Math.cos(elapsed + i * 1.1) * 0.05;  // leve movimiento horizontal X
    positions[i * 3 + 2] = basePositions[i * 3 + 2] + Math.sin(elapsed + i * 1.3) * 0.05; // movimiento Z
  }
  particleSystem.geometry.attributes.position.needsUpdate = true;
}