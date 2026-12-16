"use client";

import React, { useEffect, useRef, useState, useMemo } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  RotateCw,
  Scan,
  Info,
  Play,
  Pause,
} from "lucide-react";
import {
  AnatomicalMuscle,
  DetailedMuscleStat,
  MuscleTimeframe,
} from "@/lib/muscle-engine";
import { haptics } from "@/lib/haptics";

interface ThreeMuscleViewerProps {
  muscleStats: Record<AnatomicalMuscle, DetailedMuscleStat>;
  timeframe: MuscleTimeframe;
  onTimeframeChange?: (timeframe: MuscleTimeframe) => void;
  className?: string;
}

// 3D Centroids for each anatomical muscle in model coordinates (model oriented with +X=front, +Z=right, Y=up)
// In model local space before rotation:
interface MuscleCentroid {
  muscle: AnatomicalMuscle;
  x: number; // Front (+) / Back (-)
  y: number; // Height (-0.5 to +0.5)
  z: number; // Left (-) / Right (+)
  radius: number;
}

const MUSCLE_CENTROIDS: MuscleCentroid[] = [
  // CHEST (Pectorales)
  { muscle: "chest", x: 0.045, y: 0.17, z: -0.042, radius: 0.065 },
  { muscle: "chest", x: 0.045, y: 0.17, z: 0.042, radius: 0.065 },

  // DELTOIDS ANTERIOR
  { muscle: "deltoids_ant", x: 0.032, y: 0.23, z: -0.095, radius: 0.05 },
  { muscle: "deltoids_ant", x: 0.032, y: 0.23, z: 0.095, radius: 0.05 },

  // DELTOIDS LATERAL
  { muscle: "deltoids_lat", x: 0.0, y: 0.23, z: -0.13, radius: 0.05 },
  { muscle: "deltoids_lat", x: 0.0, y: 0.23, z: 0.13, radius: 0.05 },

  // DELTOIDS POSTERIOR
  { muscle: "deltoids_post", x: -0.035, y: 0.22, z: -0.095, radius: 0.05 },
  { muscle: "deltoids_post", x: -0.035, y: 0.22, z: 0.095, radius: 0.05 },

  // BICEPS
  { muscle: "biceps", x: 0.02, y: 0.12, z: -0.125, radius: 0.055 },
  { muscle: "biceps", x: 0.02, y: 0.12, z: 0.125, radius: 0.055 },

  // TRICEPS
  { muscle: "triceps", x: -0.028, y: 0.12, z: -0.125, radius: 0.055 },
  { muscle: "triceps", x: -0.028, y: 0.12, z: 0.125, radius: 0.055 },

  // FOREARMS
  { muscle: "forearms", x: 0.005, y: -0.04, z: -0.135, radius: 0.06 },
  { muscle: "forearms", x: 0.005, y: -0.04, z: 0.135, radius: 0.06 },

  // ABS (Rectus Abdominis)
  { muscle: "abs", x: 0.045, y: 0.06, z: 0.0, radius: 0.07 },
  { muscle: "abs", x: 0.045, y: -0.01, z: 0.0, radius: 0.06 },

  // OBLIQUES
  { muscle: "obliques", x: 0.03, y: 0.04, z: -0.065, radius: 0.055 },
  { muscle: "obliques", x: 0.03, y: 0.04, z: 0.065, radius: 0.055 },

  // TRAPEZIUS
  { muscle: "traps", x: -0.032, y: 0.26, z: 0.0, radius: 0.075 },
  { muscle: "traps", x: -0.038, y: 0.18, z: 0.0, radius: 0.06 },

  // LATS (Dorsales)
  { muscle: "lats", x: -0.038, y: 0.12, z: -0.065, radius: 0.065 },
  { muscle: "lats", x: -0.038, y: 0.12, z: 0.065, radius: 0.065 },

  // LOWER BACK (Lumbares)
  { muscle: "lower_back", x: -0.038, y: 0.02, z: 0.0, radius: 0.06 },

  // GLUTES (Glúteos)
  { muscle: "glutes", x: -0.042, y: -0.11, z: -0.045, radius: 0.075 },
  { muscle: "glutes", x: -0.042, y: -0.11, z: 0.045, radius: 0.075 },

  // QUADS (Cuádriceps)
  { muscle: "quads", x: 0.038, y: -0.25, z: -0.052, radius: 0.08 },
  { muscle: "quads", x: 0.038, y: -0.25, z: 0.052, radius: 0.08 },
  { muscle: "quads", x: 0.032, y: -0.34, z: -0.048, radius: 0.06 }, // Vastus medialis
  { muscle: "quads", x: 0.032, y: -0.34, z: 0.048, radius: 0.06 },

  // HAMSTRINGS (Isquiosurales)
  { muscle: "hamstrings", x: -0.035, y: -0.26, z: -0.052, radius: 0.08 },
  { muscle: "hamstrings", x: -0.035, y: -0.26, z: 0.052, radius: 0.08 },

  // CALVES (Gemelos & Sóleo)
  { muscle: "calves", x: -0.015, y: -0.42, z: -0.052, radius: 0.065 },
  { muscle: "calves", x: -0.015, y: -0.42, z: 0.052, radius: 0.065 },
  { muscle: "calves", x: 0.015, y: -0.42, z: -0.052, radius: 0.055 }, // Tibialis anterior
  { muscle: "calves", x: 0.015, y: -0.42, z: 0.052, radius: 0.055 },
];

// Color definitions for heatmap
const HEATMAP_COLORS = {
  inactive: new THREE.Color(0x131626),
  light: new THREE.Color(0x00e1ff),
  moderate: new THREE.Color(0x00f59b),
  high: new THREE.Color(0xd4ff00),
  peak: new THREE.Color(0xffbb00),
  selected: new THREE.Color(0x00ffff),
};

export default function ThreeMuscleViewer({
  muscleStats,
  timeframe,
  onTimeframeChange,
  className = "",
}: ThreeMuscleViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [selectedMuscle, setSelectedMuscle] = useState<AnatomicalMuscle | null>("chest");
  const [isScannerActive, setIsScannerActive] = useState<boolean>(false);
  const [isAutoRotate, setIsAutoRotate] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [cameraPreset, setCameraPresetState] = useState<"front" | "back" | "left" | "right">("front");
  const [loadError, setLoadError] = useState<string | null>(null);

  // References to three objects for runtime updates
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const meshRef = useRef<THREE.Mesh | null>(null);
  const scannerBeamRef = useRef<THREE.Mesh | null>(null);
  const reticleBeaconRef = useRef<THREE.Group | null>(null);
  const origPositionsRef = useRef<Float32Array | null>(null);

  // Color mapper for intensity
  const getIntensityColor = React.useCallback(
    (muscle: AnatomicalMuscle, isSelected: boolean) => {
      if (isSelected) return HEATMAP_COLORS.selected;
      const stat = muscleStats[muscle];
      if (!stat || stat.volumeKg === 0) return null;
      if (stat.intensityLevel === "peak") return HEATMAP_COLORS.peak;
      if (stat.intensityLevel === "high") return HEATMAP_COLORS.high;
      if (stat.intensityLevel === "moderate") return HEATMAP_COLORS.moderate;
      return HEATMAP_COLORS.light;
    },
    [muscleStats]
  );

  // Recompute vertex colors on the mesh
  const updateHeatmapColors = React.useCallback(() => {
    const mesh = meshRef.current;
    const origPositions = origPositionsRef.current;
    if (!mesh || !origPositions) return;

    const geometry = mesh.geometry;
    const vertexCount = origPositions.length / 3;
    let colorAttr = geometry.getAttribute("color") as THREE.BufferAttribute;

    if (!colorAttr || colorAttr.count !== vertexCount) {
      colorAttr = new THREE.BufferAttribute(new Float32Array(vertexCount * 3), 3);
      geometry.setAttribute("color", colorAttr);
    }

    const colors = colorAttr.array as Float32Array;
    const baseColor = HEATMAP_COLORS.inactive;

    for (let i = 0; i < vertexCount; i++) {
      const vx = origPositions[i * 3];
      const vy = origPositions[i * 3 + 1];
      const vz = origPositions[i * 3 + 2];

      let r = baseColor.r;
      let g = baseColor.g;
      let b = baseColor.b;
      let maxWeight = 0;

      for (let c = 0; c < MUSCLE_CENTROIDS.length; c++) {
        const centroid = MUSCLE_CENTROIDS[c];
        const isSelected = selectedMuscle === centroid.muscle;
        const targetColor = getIntensityColor(centroid.muscle, isSelected);

        if (!targetColor) continue;

        const dx = vx - centroid.x;
        const dy = vy - centroid.y;
        const dz = vz - centroid.z;
        const distSq = dx * dx + dy * dy + dz * dz;
        const radSq = centroid.radius * centroid.radius;

        if (distSq < radSq) {
          const weight = Math.pow(1 - Math.sqrt(distSq) / centroid.radius, isSelected ? 1.4 : 1.8);
          if (weight > maxWeight) {
            maxWeight = weight;
            r = THREE.MathUtils.lerp(r, targetColor.r, weight * (isSelected ? 0.98 : 0.88));
            g = THREE.MathUtils.lerp(g, targetColor.g, weight * (isSelected ? 0.98 : 0.88));
            b = THREE.MathUtils.lerp(b, targetColor.b, weight * (isSelected ? 0.98 : 0.88));
          }
        }
      }

      colors[i * 3] = r;
      colors[i * 3 + 1] = g;
      colors[i * 3 + 2] = b;
    }

    colorAttr.needsUpdate = true;
    (mesh.material as THREE.MeshStandardMaterial).needsUpdate = true;
  }, [selectedMuscle, getIntensityColor]);

  // Position reticle beacon on selected muscle
  const updateReticlePosition = React.useCallback(() => {
    if (!reticleBeaconRef.current) return;
    if (!selectedMuscle) {
      reticleBeaconRef.current.visible = false;
      return;
    }

    const centroids = MUSCLE_CENTROIDS.filter((c) => c.muscle === selectedMuscle);
    if (centroids.length === 0) {
      reticleBeaconRef.current.visible = false;
      return;
    }

    // Use front-most centroid or primary
    const target = centroids[0];
    reticleBeaconRef.current.position.set(target.z, target.y, target.x);
    reticleBeaconRef.current.visible = true;
  }, [selectedMuscle]);

  const updateHeatmapColorsRef = useRef(updateHeatmapColors);
  const updateReticlePositionRef = useRef(updateReticlePosition);
  const isScannerActiveRef = useRef(isScannerActive);

  useEffect(() => {
    updateHeatmapColorsRef.current = updateHeatmapColors;
    updateReticlePositionRef.current = updateReticlePosition;
    isScannerActiveRef.current = isScannerActive;
  }, [updateHeatmapColors, updateReticlePosition, isScannerActive]);

  // Three.js Mount & Animation Loop
  useEffect(() => {
    if (!canvasRef.current || !containerRef.current) return;

    let isDisposed = false;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    const width = container.clientWidth || 340;
    const height = 440;

    // 1. Scene setup
    const scene = new THREE.Scene();
    sceneRef.current = scene;

    // 2. Camera setup
    // El lienzo queda parcialmente tapado por la barra de navegación inferior:
    // se apunta la cámara un poco más abajo del centro del cuerpo para que el
    // modelo aparezca más alto en el cuadro y se vean también las piernas.
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(0, -0.05, 1.8);
    cameraRef.current = camera;

    // 3. Renderer setup
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;

    // 4. OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 1.1;
    controls.maxDistance = 2.8;
    controls.minPolarAngle = Math.PI * 0.25;
    controls.maxPolarAngle = Math.PI * 0.75;
    controls.target.set(0, 0, 0);
    controlsRef.current = controls;

    // 5. Cinematic Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.75);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0x00e1ff, 2.2);
    keyLight.position.set(2, 3, 3);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x00d68f, 1.6);
    fillLight.position.set(-2.5, 1.5, 2.5);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xccff00, 2.4);
    rimLight.position.set(0, 3, -3.5);
    scene.add(rimLight);

    const bottomFloorGlow = new THREE.PointLight(0x00d68f, 1.2, 3);
    bottomFloorGlow.position.set(0, -0.6, 0);
    scene.add(bottomFloorGlow);

    // 6. Holographic Cyber Podium (Floor circles)
    const podiumGroup = new THREE.Group();
    podiumGroup.position.set(0, -0.52, 0);

    const ringGeo1 = new THREE.RingGeometry(0.32, 0.33, 48);
    const ringMat1 = new THREE.MeshBasicMaterial({ color: 0x00f59b, side: THREE.DoubleSide, transparent: true, opacity: 0.6 });
    const ring1 = new THREE.Mesh(ringGeo1, ringMat1);
    ring1.rotation.x = Math.PI / 2;
    podiumGroup.add(ring1);

    const ringGeo2 = new THREE.RingGeometry(0.44, 0.445, 64);
    const ringMat2 = new THREE.MeshBasicMaterial({ color: 0x00e1ff, side: THREE.DoubleSide, transparent: true, opacity: 0.4 });
    const ring2 = new THREE.Mesh(ringGeo2, ringMat2);
    ring2.rotation.x = Math.PI / 2;
    podiumGroup.add(ring2);

    scene.add(podiumGroup);

    // 7. Laser Scanner Beam Mesh
    const scannerGeo = new THREE.RingGeometry(0.01, 0.34, 48);
    const scannerMat = new THREE.MeshBasicMaterial({
      color: 0x00e1ff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65,
    });
    const scannerBeam = new THREE.Mesh(scannerGeo, scannerMat);
    scannerBeam.rotation.x = Math.PI / 2;
    scannerBeam.visible = false;
    scene.add(scannerBeam);
    scannerBeamRef.current = scannerBeam;

    // 8. 3D Reticle Targeting Beacon
    const beaconGroup = new THREE.Group();
    const beaconRingGeo = new THREE.RingGeometry(0.024, 0.028, 32);
    const beaconRingMat = new THREE.MeshBasicMaterial({ color: 0x00f59b, side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
    const beaconRing = new THREE.Mesh(beaconRingGeo, beaconRingMat);
    beaconGroup.add(beaconRing);

    const beaconDotGeo = new THREE.SphereGeometry(0.008, 16, 16);
    const beaconDotMat = new THREE.MeshBasicMaterial({ color: 0xd4ff00 });
    const beaconDot = new THREE.Mesh(beaconDotGeo, beaconDotMat);
    beaconGroup.add(beaconDot);

    beaconGroup.visible = false;
    scene.add(beaconGroup);
    reticleBeaconRef.current = beaconGroup;

    // 9. Load 3D Human Body Model
    const loader = new GLTFLoader();
    loader.load(
      "/models/human_body.glb",
      (gltf) => {
        if (isDisposed) return;

        let foundMesh: THREE.Mesh | null = null;
        gltf.scene.traverse((child) => {
          if (!foundMesh && child instanceof THREE.Mesh) {
            foundMesh = child;
          }
        });

        if (foundMesh) {
          const mesh = foundMesh as THREE.Mesh;
          const posAttr = mesh.geometry.getAttribute("position");
          origPositionsRef.current = new Float32Array(posAttr.array);

          // Standard athletic material with vertex colors
          const material = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.38,
            metalness: 0.32,
          });
          mesh.material = material;

          // Rotate to face camera (+X becomes front)
          mesh.rotation.y = Math.PI / 2;
          scene.add(mesh);
          meshRef.current = mesh;

          setIsLoading(false);
          updateHeatmapColorsRef.current();
          updateReticlePositionRef.current();
        } else {
          setLoadError("No se encontró la geometría 3D");
          setIsLoading(false);
        }
      },
      undefined,
      (err) => {
        console.error("Error cargando modelo 3D:", err);
        setLoadError("Error cargando el modelo anatómico 3D");
        setIsLoading(false);
      }
    );

    // 10. Click Raycasting
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    const handleCanvasClick = (event: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouse, camera);
      if (!meshRef.current) return;

      const intersects = raycaster.intersectObject(meshRef.current, false);
      if (intersects.length > 0) {
        const hit = intersects[0];
        // Convert hit point to model local coordinates
        const localPoint = meshRef.current.worldToLocal(hit.point.clone());

        // Find closest muscle centroid
        let closestMuscle: AnatomicalMuscle | null = null;
        let minDistance = Infinity;

        for (const centroid of MUSCLE_CENTROIDS) {
          const dx = localPoint.x - centroid.x;
          const dy = localPoint.y - centroid.y;
          const dz = localPoint.z - centroid.z;
          const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

          if (dist < centroid.radius * 1.3 && dist < minDistance) {
            minDistance = dist;
            closestMuscle = centroid.muscle;
          }
        }

        if (closestMuscle) {
          haptics.selection();
          setSelectedMuscle(closestMuscle);
        }
      }
    };

    canvas.addEventListener("click", handleCanvasClick);

    // 11. Animation Render Loop
    let animationFrameId: number;
    let scanY = 0.48;
    let scanDir = -1;
    // Fuera de pantalla el bucle se detiene por completo (antes seguía a 60 fps
    // aunque el usuario estuviera en otra pestaña o sección).
    let isPaused = false;

    const animate = () => {
      if (isDisposed) return;
      if (isPaused) {
        animationFrameId = 0;
        return;
      }
      animationFrameId = requestAnimationFrame(animate);

      controls.update();

      // Rotate podium slowly
      podiumGroup.rotation.y += 0.003;

      // Laser scanner animation
      if (scannerBeamRef.current && isScannerActiveRef.current) {
        scannerBeamRef.current.visible = true;
        scanY += scanDir * 0.008;
        if (scanY < -0.48) {
          scanY = -0.48;
          scanDir = 1;
        } else if (scanY > 0.48) {
          scanY = 0.48;
          scanDir = -1;
        }
        scannerBeamRef.current.position.y = scanY;
      } else if (scannerBeamRef.current) {
        scannerBeamRef.current.visible = false;
      }

      // Reticle pulse
      if (reticleBeaconRef.current && reticleBeaconRef.current.visible) {
        reticleBeaconRef.current.lookAt(camera.position);
      }

      renderer.render(scene, camera);
    };

    animate();

    // Resize observer
    const handleResize = () => {
      if (!containerRef.current || isDisposed) return;
      const newWidth = containerRef.current.clientWidth || 340;
      camera.aspect = newWidth / height;
      camera.updateProjectionMatrix();
      renderer.setSize(newWidth, height);
    };

    window.addEventListener("resize", handleResize);

    // Pausa el render cuando el visor no está visible
    const visibilityObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries[0]?.isIntersecting ?? true;
        isPaused = !visible;
        if (visible && !animationFrameId && !isDisposed) {
          animate();
        }
      },
      { threshold: 0.05 },
    );
    visibilityObserver.observe(canvas);

    // Pausa también cuando la pestaña pasa a segundo plano
    const handleVisibilityChange = () => {
      const hidden = document.visibilityState === "hidden";
      isPaused = hidden;
      if (!hidden && !animationFrameId && !isDisposed) {
        animate();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      isDisposed = true;
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener("resize", handleResize);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      visibilityObserver.disconnect();
      canvas.removeEventListener("click", handleCanvasClick);
      renderer.dispose();
      controls.dispose();
    };
  }, []);

  // Update heatmap when stats or selection change
  useEffect(() => {
    updateHeatmapColors();
    updateReticlePosition();
  }, [updateHeatmapColors, updateReticlePosition]);

  // Update scanner visibility
  useEffect(() => {
    if (scannerBeamRef.current) {
      scannerBeamRef.current.visible = isScannerActive;
    }
  }, [isScannerActive]);

  // Update auto rotate
  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = isAutoRotate;
      controlsRef.current.autoRotateSpeed = 2.5;
    }
  }, [isAutoRotate]);

  // Camera presets
  const setCameraPreset = (preset: "front" | "back" | "left" | "right") => {
    haptics.selection();
    setCameraPresetState(preset);
    if (!cameraRef.current || !controlsRef.current) return;
    const dist = 1.8;

    if (preset === "front") {
      cameraRef.current.position.set(0, 0.02, dist);
    } else if (preset === "back") {
      cameraRef.current.position.set(0, 0.02, -dist);
    } else if (preset === "left") {
      cameraRef.current.position.set(-dist, 0.02, 0);
    } else if (preset === "right") {
      cameraRef.current.position.set(dist, 0.02, 0);
    }

    controlsRef.current.target.set(0, 0, 0);
    controlsRef.current.update();
  };

  // Biomechanical symmetry metrics
  const biomechanics = useMemo(() => {
    const pushVol =
      (muscleStats.chest?.volumeKg || 0) +
      (muscleStats.deltoids_ant?.volumeKg || 0) +
      (muscleStats.deltoids_lat?.volumeKg || 0) +
      (muscleStats.triceps?.volumeKg || 0);

    const pullVol =
      (muscleStats.lats?.volumeKg || 0) +
      (muscleStats.traps?.volumeKg || 0) +
      (muscleStats.deltoids_post?.volumeKg || 0) +
      (muscleStats.biceps?.volumeKg || 0) +
      (muscleStats.forearms?.volumeKg || 0);

    const totalTorso = pushVol + pullVol;
    const pushRatio = totalTorso > 0 ? Math.round((pushVol / totalTorso) * 100) : 50;
    const pullRatio = totalTorso > 0 ? 100 - pushRatio : 50;

    const upperVol = totalTorso + (muscleStats.abs?.volumeKg || 0) + (muscleStats.obliques?.volumeKg || 0);
    const lowerVol =
      (muscleStats.quads?.volumeKg || 0) +
      (muscleStats.hamstrings?.volumeKg || 0) +
      (muscleStats.glutes?.volumeKg || 0) +
      (muscleStats.calves?.volumeKg || 0);

    const totalBody = upperVol + lowerVol;
    const upperRatio = totalBody > 0 ? Math.round((upperVol / totalBody) * 100) : 50;
    const lowerRatio = totalBody > 0 ? 100 - upperRatio : 50;
    const activeCount = Object.values(muscleStats).filter((s) => s.volumeKg > 0).length;

    return {
      pushRatio,
      pullRatio,
      upperRatio,
      lowerRatio,
      activeCount,
      totalEffective: totalBody,
    };
  }, [muscleStats]);

  const selectedStat = selectedMuscle ? muscleStats[selectedMuscle] : null;

  return (
    <div className={`flex flex-col gap-4 ${className}`} ref={containerRef}>
      {/* View Presets & Tools Bar */}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Preset Angle Buttons */}
          <div
            role="group"
            aria-label="Vista del músculo"
            className="flex items-center gap-1 rounded-2xl bg-panel p-1 text-[13px] font-bold shadow-inner"
          >
            {(
              [
                ["front", "Frontal"],
                ["right", "Perfil"],
                ["back", "Dorsal"],
              ] as const
            ).map(([preset, label]) => (
              <button
                key={preset}
                type="button"
                aria-pressed={cameraPreset === preset}
                onClick={() => setCameraPreset(preset)}
                className={`fx-press flex h-11 items-center rounded-xl px-3 transition-colors ${
                  cameraPreset === preset
                    ? "bg-primary text-black shadow-sm"
                    : "text-[color:var(--text-secondary)] hover:text-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* 360 Spin & Scanner Tools */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-pressed={isAutoRotate}
              onClick={() => {
                haptics.tick();
                setIsAutoRotate(!isAutoRotate);
              }}
              className={`fx-press flex h-11 items-center gap-1.5 rounded-xl px-3 text-[13px] font-bold transition-colors cursor-pointer ${
                isAutoRotate
                  ? "bg-primary text-black shadow-sm"
                  : "fx-inset text-[color:var(--text-secondary)] hover:text-foreground"
              }`}
              title="Giro automático 360°"
            >
              {isAutoRotate ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              <span>360°</span>
            </button>
            <button
              type="button"
              aria-label={isScannerActive ? "Desactivar escáner biométrico" : "Activar escáner biométrico"}
              aria-pressed={isScannerActive}
              onClick={() => {
                haptics.tick();
                setIsScannerActive(!isScannerActive);
              }}
              className={`fx-press flex h-11 w-11 items-center justify-center gap-1.5 rounded-xl text-[13px] font-bold transition-colors cursor-pointer ${
                isScannerActive
                  ? "bg-primary text-black shadow-sm"
                  : "fx-inset text-[color:var(--text-secondary)] hover:text-foreground"
              }`}
              title="Escáner biométrico"
            >
              <Scan className={`h-4 w-4 ${isScannerActive ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Escáner</span>
            </button>
          </div>
        </div>

        {/* Timeframe: pestaña completa, no abreviaturas que se cortan */}
        {onTimeframeChange && (
          <div
            role="group"
            aria-label="Periodo del mapa muscular"
            className="grid grid-cols-3 gap-1 rounded-2xl bg-panel p-1 text-[13px] font-bold shadow-inner"
          >
            {(["week", "month", "all"] as MuscleTimeframe[]).map((tf) => (
              <button
                key={tf}
                type="button"
                aria-pressed={timeframe === tf}
                onClick={() => {
                  haptics.tick();
                  onTimeframeChange(tf);
                }}
                className={`fx-press flex h-11 items-center justify-center rounded-xl px-2 transition-colors ${
                  timeframe === tf
                    ? "bg-primary text-black shadow-sm"
                    : "text-[color:var(--text-secondary)] hover:text-foreground"
                }`}
              >
                {tf === "week" ? "Semana" : tf === "month" ? "Mes" : "Total"}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main 3D Canvas Stage */}
      <div className="fx-media relative flex flex-col items-center justify-center h-[520px] bg-gradient-to-b from-stage-hi via-stage-mid to-stage-lo rounded-3xl shadow-2xl overflow-hidden touch-none">
        {/* Ambient Volumetric Neons */}
        <div className="pointer-events-none absolute -top-10 -left-10 w-64 h-64 rounded-full bg-primary/15 blur-[100px]" />
        <div className="pointer-events-none absolute -bottom-10 -right-10 w-64 h-64 rounded-full bg-info/15 blur-[100px]" />

        {/* HUD Overlay Top Telemetry */}
        <div className="absolute top-3 left-3 right-3 flex items-start justify-between gap-2 pointer-events-none z-20 text-xs text-zinc-400">
          <div className="flex items-center gap-1.5 bg-scrim/40 rounded-full px-2.5 py-1 backdrop-blur-sm">
            {/* Solo late cuando gira de verdad: antes decía "ROTACIÓN 360°
                ACTIVA" con el giro apagado. */}
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isAutoRotate ? "bg-primary animate-ping" : "bg-zinc-600"
              }`}
            />
            <span className={isAutoRotate ? "text-primary font-bold" : "text-zinc-500"}>
              {isAutoRotate ? "360° ACTIVO" : "360° APAGADO"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {/* Texto corto (F6.2): «SIN MÚSCULOS TRABAJADOS AÚN» y
                «12/16 MÚSCULOS TRABAJADOS» no cabían en la píldora en móvil
                estrecho y partían en dos líneas (medido a 375 y 412 px); estas
                formas caben en una. */}
            <span
              className={`px-2.5 py-0.5 rounded-full font-semibold ${
                biomechanics.activeCount > 0
                  ? "bg-primary/20 text-primary border border-primary/40"
                  : "bg-scrim/50 text-zinc-400"
              }`}
            >
              {biomechanics.activeCount > 0
                ? `${biomechanics.activeCount}/16 músculos`
                : "Sin músculos aún"}
            </span>
          </div>
        </div>

        {/* Loading / Error State */}
        {isLoading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 z-30 bg-white/95 dark:bg-[#0A0B10]/80 backdrop-blur-sm">
            <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            <span className="text-xs text-zinc-400">Cargando Escenario 3D...</span>
          </div>
        )}

        {loadError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 z-30 p-4 text-center">
            <Info className="w-6 h-6 text-red-400" />
            <span className="text-xs text-red-300">{loadError}</span>
          </div>
        )}

        {/* WebGL Canvas */}
        <canvas ref={canvasRef} className="w-full h-full cursor-grab active:cursor-grabbing outline-none" />

        {/* 360 Touch Drag & Tap Instructions */}
        <div className="absolute bottom-11 left-4 right-4 flex items-center justify-center pointer-events-none z-20 text-[12px] text-zinc-400">
          <span className="flex items-center gap-1.5 bg-scrim/40 rounded-full px-3 py-1 backdrop-blur-sm">
            <RotateCw className="w-3 h-3 text-primary" />
            Arrastra para girar · Toca un músculo
          </span>
        </div>

        {/* Heatmap Spectrum Legend */}
        <div className="absolute bottom-0 left-0 right-0 flex items-center justify-between px-4 py-2.5 bg-scrim/40 border-t border-hairline-soft text-[12px] z-20 backdrop-blur-sm">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-slate-200 dark:bg-[#131626] border-slate-300 dark:border-white/20" />
            <span className="text-slate-500 dark:text-zinc-400">Inactivo</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[var(--volt)] shadow-[0_0_6px_rgba(201,242,39,0.7)]" />
            <span className="text-slate-600 dark:text-zinc-400">Leve</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-primary" />
            <span className="text-primary font-bold">Óptimo</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[var(--volt)] shadow-[0_0_8px_rgba(201,242,39,0.7)]" />
            <span className="text-emerald-700 dark:text-[color:var(--volt)] font-semibold">Hipertrofia</span>
          </div>
        </div>
      </div>

      {/* Biomechanical Symmetry & Balance Panel */}
      <div className="grid grid-cols-2 gap-2.5">
        {/* Push vs Pull Postural Ratio */}
        <div className="fx-card rounded-2xl p-3 shadow-sm dark:shadow-lg">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[12px] font-bold text-slate-500 dark:text-zinc-400">
              Empuje vs Tracción
            </span>
            <span className="text-[12px] text-primary font-semibold">
              {biomechanics.pushRatio}% / {biomechanics.pullRatio}%
            </span>
          </div>
          <div className="w-full bg-slate-200 dark:bg-[#0d101a] h-2 rounded-full overflow-hidden flex">
            <div
              className="h-full bg-gradient-to-r from-[#8FB800] to-primary transition-all duration-500"
              style={{ width: `${biomechanics.pushRatio}%` }}
              title="Empuje (Pecho/Hombro/Tríceps)"
            />
            <div
              className="h-full bg-gradient-to-r from-[color:var(--volt)] to-[#8FB800] transition-all duration-500"
              style={{ width: `${biomechanics.pullRatio}%` }}
              title="Tracción (Espalda/Dorsal/Bíceps)"
            />
          </div>
          <span className="text-[12px] text-slate-500 dark:text-zinc-400 block mt-1.5">
            {biomechanics.pushRatio >= 45 && biomechanics.pushRatio <= 55
              ? "Equilibrio postural óptimo"
              : biomechanics.pushRatio > 55
              ? "Mayor volumen en empuje"
              : "Mayor volumen en tracción"}
          </span>
        </div>

        {/* Upper vs Lower Body Ratio */}
        <div className="fx-card rounded-2xl p-3 shadow-sm dark:shadow-lg">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[12px] font-bold text-slate-500 dark:text-zinc-400">
              Torso vs Piernas
            </span>
            <span className="text-[12px] text-emerald-700 dark:text-[color:var(--volt)] font-semibold">
              {biomechanics.upperRatio}% / {biomechanics.lowerRatio}%
            </span>
          </div>
          <div className="w-full bg-slate-200 dark:bg-[#0d101a] h-2 rounded-full overflow-hidden flex">
            <div
              className="h-full bg-gradient-to-r from-[color:var(--volt)] to-[#8FB800] transition-all duration-500"
              style={{ width: `${biomechanics.upperRatio}%` }}
              title="Tren Superior & Core"
            />
            <div
              className="h-full bg-gradient-to-r from-purple-500 to-pink-500 transition-all duration-500"
              style={{ width: `${biomechanics.lowerRatio}%` }}
              title="Tren Inferior"
            />
          </div>
          <span className="text-[12px] text-slate-500 dark:text-zinc-400 block mt-1.5">
            {biomechanics.upperRatio >= 45 && biomechanics.upperRatio <= 55
              ? "Equilibrio tren superior/inferior"
              : biomechanics.upperRatio > 55
              ? "Mayor volumen en tren superior"
              : "Mayor volumen en piernas"}
          </span>
        </div>
      </div>

      {/* Detailed Selected Muscle Holographic Card */}
      {selectedStat && (
        <div className="bg-white fx-surface border-primary/30 rounded-3xl p-4 sm:p-5 shadow-sm dark:shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-primary/10 rounded-full blur-2xl pointer-events-none" />

          <div className="flex items-start justify-between gap-3 relative z-10">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[12px] font-semibold text-primary bg-primary/10 border-primary/30 px-2.5 py-0.5 rounded-full">
                  {selectedStat.info.majorGroup}
                </span>
                <span className="text-[12px] text-slate-500 dark:text-zinc-400">
                  {selectedStat.info.scientificName}
                </span>
              </div>
              <h4 className="text-lg font-semibold text-slate-900 dark:text-white tracking-tight">
                {selectedStat.info.name}
              </h4>
              <p className="text-xs text-slate-600 dark:text-zinc-400 mt-1 leading-relaxed">
                {selectedStat.info.description}
              </p>
            </div>

            {/* Intensity Pill */}
            <div className="text-right flex-shrink-0"> <span className={`inline-block px-3 py-1 rounded-full text-[12px] font-mono font-semibold ${ selectedStat.intensityLevel ==="peak"
                    ? "bg-primary/20 text-primary border-primary/40 shadow-sm"
                    : selectedStat.intensityLevel === "high"
                    ? "bg-primary/20 text-primary border-primary/40 shadow-sm"
                    : selectedStat.intensityLevel === "moderate"
                    ? "bg-info-soft text-emerald-700 dark:text-[color:var(--volt)] border-[color:var(--volt)]/30"
                    : selectedStat.intensityLevel === "light"
                    ? "bg-info-soft text-blue-600 dark:text-blue-300 border-blue-500/30"
                    : "bg-slate-100 dark:bg-white/5 text-slate-500 dark:text-zinc-400"
                }`}
              >
                {selectedStat.intensityLevel === "peak"
                  ? "Hipertrofia Máx."
                  : selectedStat.intensityLevel === "high"
                  ? "Alta Carga"
                  : selectedStat.intensityLevel === "moderate"
                  ? "Carga Óptima"
                  : selectedStat.intensityLevel === "light"
                  ? "Activación Leve"
                  : "Listo / Recuperado"}
              </span>
            </div>
          </div>

          {/* Metrics Grid */}
          <div className="grid grid-cols-3 gap-2 mt-4 pt-3.5 shadow-[inset_0_1px_0_var(--fx-hairline)] text-center relative z-10">
            <div className="bg-inset rounded-2xl p-2.5 border-hairline-soft">
              <span className="text-[12px] text-zinc-500 block">Carga Estimada</span>
              <span className="text-base font-semibold text-white">
                {Math.round(selectedStat.volumeKg)}{" "}
                <span className="text-[12px] text-zinc-400">kg</span>
              </span>
            </div>
            <div className="bg-inset rounded-2xl p-2.5 border-hairline-soft">
              <span className="text-[12px] text-zinc-500 block">Series Totales</span>
              <span className="text-base font-semibold text-primary">
                {selectedStat.totalSets}{" "}
                <span className="text-[12px] text-zinc-400">sets</span>
              </span>
            </div>
            <div className="bg-inset rounded-2xl p-2.5 border-hairline-soft">
              <span className="text-[12px] text-zinc-500 block">Repeticiones</span>
              <span className="text-base font-semibold text-emerald-700 dark:text-[color:var(--volt)]">
                {selectedStat.totalReps}{" "}
                <span className="text-[12px] text-zinc-400">reps</span>
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
