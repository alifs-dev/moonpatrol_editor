import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

const MobileOrientationVisualization = () => {
  const mountRef = useRef(null);
  const [selectedMobileIndex, setSelectedMobileIndex] = useState(0);
  const [useCalculated, setUseCalculated] = useState(false);
  const [useAPI, setUseAPI] = useState(false);
  const [apiUrl, setApiUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [autoRotate, setAutoRotate] = useState(true);
  const phoneGroupsRef = useRef([]);
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const isDraggingRef = useRef(false);
  const previousMousePositionRef = useRef({ x: 0, y: 0 });
  const cameraAngleRef = useRef({ theta: 0, phi: Math.PI / 6 });
  const cameraDistanceRef = useRef(8);

  const defaultData = [
    {"moonpatrol":{"version":"1.0.0","timestamp":"2026-01-10T02:44:07.829989","zoom":1.0,"gps":{"latitude":43.5206366,"longitude":0.8173999,"altitude_gps":0.0,"altitude_api":246.0,"accuracy":82.5,"speed":0.0,"heading":0.0},"sensors":{"accelerometer":{"x":-0.5841852426528931,"y":7.412448406219482,"z":-6.457161903381348,"unit":"m/s?"},"gyroscope":{"x":-0.002130528911948204,"y":-0.041545312851667404,"z":0.024501081556081772,"unit":"rad/s"},"magnetometer":{"x":-6.239999771118164,"y":-43.86000061035156,"z":6.480000019073486,"unit":"?T"}},"orientation":{"roll":131.05990523125763,"pitch":-3.4008369775485576,"yaw":261.9028203484312},"battery":{"level":9,"unit":"%"},"device":{"model":"SM-A505FN","manufacturer":"samsung","version":"11"}}}
  ];

  const [data, setData] = useState(defaultData);

  // Fonction pour récupérer les données depuis l'API
  const fetchDataFromAPI = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`${apiUrl}/api/forensic`);
      if (!response.ok) {
        throw new Error(`Erreur HTTP: ${response.status}`);
      }
      const jsonData = await response.json();
      // S'assurer que c'est un array
      const dataArray = Array.isArray(jsonData) ? jsonData : [jsonData];
      setData(dataArray);
      setLoading(false);
    } catch (err) {
      setError(err.message);
      setLoading(false);
      console.error('Erreur lors de la récupération des données:', err);
    }
  };

  // Calcul de l'orientation à partir des capteurs
  const calculateOrientation = (accel, mag) => {
    const { x, y, z } = accel;
    const roll = Math.atan2(y, Math.sqrt(x * x + z * z)) * (180 / Math.PI);
    const pitch = Math.atan2(-x, Math.sqrt(y * y + z * z)) * (180 / Math.PI);
    const yaw = Math.atan2(mag.y, mag.x) * (180 / Math.PI);
    return { roll, pitch, yaw };
  };

  // Conversion coordonnées GPS vers position 3D
  const latLonToVector3 = (lat, lon, radius) => {
    const phi = (90 - lat) * (Math.PI / 180);
    const theta = (lon + 180) * (Math.PI / 180);
    
    const x = -radius * Math.sin(phi) * Math.cos(theta);
    const y = radius * Math.cos(phi);
    const z = radius * Math.sin(phi) * Math.sin(theta);
    
    return new THREE.Vector3(x, y, z);
  };

  // Créer un mobile 3D
  const createPhoneMesh = (mobileData, color) => {
    const phoneGroup = new THREE.Group();

    // Corps du téléphone
    const phoneGeometry = new THREE.BoxGeometry(0.4, 0.8, 0.05);
    const phoneMaterial = new THREE.MeshPhongMaterial({ 
      color: color,
      shininess: 100
    });
    const phone = new THREE.Mesh(phoneGeometry, phoneMaterial);
    phoneGroup.add(phone);

    // Écran
    const screenGeometry = new THREE.BoxGeometry(0.35, 0.7, 0.025);
    let screenMaterial;
    
    if (mobileData.image && mobileData.image.data) {
      const textureLoader = new THREE.TextureLoader();
      const imageData = mobileData.image.data.startsWith('data:') 
        ? mobileData.image.data 
        : `data:image/jpeg;base64,${mobileData.image.data}`;
      
      const texture = textureLoader.load(imageData);
      screenMaterial = new THREE.MeshPhongMaterial({ 
        map: texture,
        emissive: 0x111111,
        emissiveIntensity: 0.2
      });
    } else {
      screenMaterial = new THREE.MeshPhongMaterial({ 
        color: 0x3498db,
        emissive: 0x2980b9,
        emissiveIntensity: 0.3
      });
    }
    
    const screen = new THREE.Mesh(screenGeometry, screenMaterial);
    screen.position.z = 0.0275;
    phoneGroup.add(screen);

    // Caméra du téléphone
    const cameraGeometry = new THREE.CircleGeometry(0.025, 16);
    const cameraMaterial = new THREE.MeshPhongMaterial({ 
      color: 0x1a1a1a,
      emissive: 0x444444
    });
    const cameraLens = new THREE.Mesh(cameraGeometry, cameraMaterial);
    cameraLens.position.set(0.125, 0.325, 0.03);
    phoneGroup.add(cameraLens);

    // Axes locaux
    const localAxes = new THREE.AxesHelper(0.5);
    phoneGroup.add(localAxes);

    // Flèche directionnelle
    const arrowGeometry = new THREE.ConeGeometry(0.05, 0.25, 8);
    const arrowMaterial = new THREE.MeshPhongMaterial({ color: 0xff0000 });
    const arrow = new THREE.Mesh(arrowGeometry, arrowMaterial);
    arrow.position.set(0, 0, 0.5);
    arrow.rotation.x = Math.PI / 2;
    phoneGroup.add(arrow);

    return phoneGroup;
  };

  useEffect(() => {
    if (!mountRef.current) return;
    
    // Nettoyer tout canvas existant
    while (mountRef.current.firstChild) {
      mountRef.current.removeChild(mountRef.current.firstChild);
    }

    // Configuration Three.js
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0a1a);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      75,
      mountRef.current.clientWidth / mountRef.current.clientHeight,
      0.1,
      1000
    );
    camera.position.set(8, 4, 8);
    camera.lookAt(0, 0, 0);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(mountRef.current.clientWidth, mountRef.current.clientHeight);
    
    if (mountRef.current) {
      mountRef.current.appendChild(renderer.domElement);
    }

    // Lumières
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.6);
    directionalLight.position.set(5, 10, 5);
    scene.add(directionalLight);

    const pointLight = new THREE.PointLight(0xffffff, 1, 100);
    pointLight.position.set(10, 10, 10);
    scene.add(pointLight);

    // Création de la Terre
    const earthGeometry = new THREE.SphereGeometry(2, 64, 64);
    const earthMaterial = new THREE.MeshPhongMaterial({
      color: 0x2233ff,
      emissive: 0x112244,
      shininess: 25
    });
    const earth = new THREE.Mesh(earthGeometry, earthMaterial);
    scene.add(earth);

    // Continents
    const continentsGeometry = new THREE.SphereGeometry(2.01, 32, 32);
    const continentsMaterial = new THREE.MeshBasicMaterial({
      color: 0x00ff00,
      wireframe: true,
      transparent: true,
      opacity: 0.3
    });
    const continents = new THREE.Mesh(continentsGeometry, continentsMaterial);
    scene.add(continents);

    // Grille
    const gridHelper = new THREE.GridHelper(10, 10, 0x444444, 0x222222);
    gridHelper.position.y = -3;
    scene.add(gridHelper);

    // Axes de référence
    const axesHelper = new THREE.AxesHelper(3);
    scene.add(axesHelper);

    // Créer tous les mobiles
    const colors = [0xff6b6b, 0x4ecdc4, 0xffe66d, 0xa8e6cf, 0xff8b94, 0xc7ceea];
    phoneGroupsRef.current = [];

    data.forEach((item, index) => {
      const mobileData = item.moonpatrol;
      const phoneGroup = createPhoneMesh(mobileData, colors[index % colors.length]);
      
      // Position GPS
      const phonePosition = latLonToVector3(
        mobileData.gps.latitude, 
        mobileData.gps.longitude, 
        2.5
      );
      phoneGroup.position.copy(phonePosition);
      
      // Orientation perpendiculaire à la Terre
      phoneGroup.lookAt(0, 0, 0);
      phoneGroup.rotateX(Math.PI / 2);
      
      // Application de l'orientation
      const orientation = useCalculated 
        ? calculateOrientation(mobileData.sensors.accelerometer, mobileData.sensors.magnetometer)
        : mobileData.orientation;
      
      const rollRad = orientation.roll * (Math.PI / 180);
      const pitchRad = orientation.pitch * (Math.PI / 180);
      const yawRad = orientation.yaw * (Math.PI / 180);
      
      phoneGroup.rotation.order = 'ZXY';
      phoneGroup.rotation.z += yawRad;
      phoneGroup.rotation.x += pitchRad;
      phoneGroup.rotation.y += rollRad;
      
      scene.add(phoneGroup);
      phoneGroupsRef.current.push({
        group: phoneGroup,
        data: mobileData
      });
    });

    // Animation
    let animationId;
    const animate = () => {
      animationId = requestAnimationFrame(animate);

      if (autoRotate && !isDraggingRef.current) {
        // Rotation automatique
        const time = Date.now() * 0.0002;
        cameraAngleRef.current.theta = time;
      }

      // Mise à jour de la position de la caméra
      const distance = cameraDistanceRef.current;
      const theta = cameraAngleRef.current.theta;
      const phi = cameraAngleRef.current.phi;

      camera.position.x = distance * Math.sin(phi) * Math.cos(theta);
      camera.position.y = distance * Math.cos(phi);
      camera.position.z = distance * Math.sin(phi) * Math.sin(theta);
      camera.lookAt(0, 0, 0);

      earth.rotation.y += 0.001;
      continents.rotation.y += 0.001;

      renderer.render(scene, camera);
    };
    animate();

    // Gestion de la souris pour rotation manuelle
    const handleMouseDown = (event) => {
      isDraggingRef.current = true;
      previousMousePositionRef.current = {
        x: event.clientX,
        y: event.clientY
      };
    };

    const handleMouseMove = (event) => {
      if (!isDraggingRef.current) return;

      const deltaX = event.clientX - previousMousePositionRef.current.x;
      const deltaY = event.clientY - previousMousePositionRef.current.y;

      cameraAngleRef.current.theta += deltaX * 0.005;
      cameraAngleRef.current.phi -= deltaY * 0.005;

      // Limiter l'angle phi pour éviter le retournement
      cameraAngleRef.current.phi = Math.max(0.1, Math.min(Math.PI - 0.1, cameraAngleRef.current.phi));

      previousMousePositionRef.current = {
        x: event.clientX,
        y: event.clientY
      };
    };

    const handleMouseUp = () => {
      isDraggingRef.current = false;
    };

    const handleWheel = (event) => {
      event.preventDefault();
      const delta = event.deltaY * 0.01;
      cameraDistanceRef.current = Math.max(3, Math.min(20, cameraDistanceRef.current + delta));
    };

    // Ajouter les événements
    const canvas = renderer.domElement;
    canvas.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    canvas.addEventListener('wheel', handleWheel, { passive: false });

    // Gestion du redimensionnement
    const handleResize = () => {
      if (mountRef.current) {
        camera.aspect = mountRef.current.clientWidth / mountRef.current.clientHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(mountRef.current.clientWidth, mountRef.current.clientHeight);
      }
    };
    window.addEventListener('resize', handleResize);

    // Nettoyage
    return () => {
      const currentMount = mountRef.current;
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      cancelAnimationFrame(animationId);
      
      if (currentMount) {
        while (currentMount.firstChild) {
          currentMount.removeChild(currentMount.firstChild);
        }
      }
      
      scene.clear();
      renderer.dispose();
      phoneGroupsRef.current = [];
      sceneRef.current = null;
      cameraRef.current = null;
    };
  }, [data, useCalculated, autoRotate]);

  const selectedMobile = data[selectedMobileIndex]?.moonpatrol;
  const calculatedOrientation = selectedMobile ? calculateOrientation(
    selectedMobile.sensors.accelerometer,
    selectedMobile.sensors.magnetometer
  ) : null;

  return (
    <div className="w-full h-screen bg-gray-900 flex">
      {/* Panneau gauche : Informations */}
      <div className="w-1/3 bg-gray-800 text-white p-4 shadow-lg overflow-y-auto">
        <h1 className="text-2xl font-bold mb-3">📱 Visualisation Multi-Mobiles</h1>
        
        {/* Sélection du mobile */}
        <div className="mb-4 bg-gray-700 p-3 rounded-lg">
          <label className="block font-semibold mb-2">Sélectionner un mobile:</label>
          <select
            value={selectedMobileIndex}
            onChange={(e) => setSelectedMobileIndex(parseInt(e.target.value))}
            className="w-full px-3 py-2 bg-gray-600 text-white rounded border border-gray-500 focus:border-blue-500 focus:outline-none"
          >
            {data.map((item, index) => (
              <option key={index} value={index}>
                Mobile {index + 1} - {item.moonpatrol.device.manufacturer} {item.moonpatrol.device.model}
              </option>
            ))}
          </select>
          <div className="mt-2 text-sm text-gray-400">
            Total: {data.length} mobile{data.length > 1 ? 's' : ''} affiché{data.length > 1 ? 's' : ''}
          </div>
        </div>
        
        {/* Mode API */}
        <div className="mb-3 flex items-center gap-3 bg-gray-700 p-3 rounded-lg">
          <span className="font-semibold">Source:</span>
          <button
            onClick={() => setUseAPI(!useAPI)}
            className={`relative inline-flex h-8 w-16 items-center rounded-full transition-colors ${
              useAPI ? 'bg-purple-500' : 'bg-gray-500'
            }`}
          >
            <span
              className={`inline-block h-6 w-6 transform rounded-full bg-white transition-transform ${
                useAPI ? 'translate-x-9' : 'translate-x-1'
              }`}
            />
          </button>
          <span className="font-semibold">
            {useAPI ? '🌐 API' : '📄 Local'}
          </span>
        </div>

        {/* Configuration API */}
        {useAPI && (
          <div className="mb-3 bg-gray-700 p-3 rounded-lg">
            <div className="flex gap-2 items-center">
              <input
                type="text"
                value={apiUrl}
                onChange={(e) => setApiUrl(e.target.value)}
                placeholder="https://votre-serveur.com"
                className="flex-1 px-3 py-2 bg-gray-600 text-white rounded border border-gray-500 focus:border-purple-500 focus:outline-none"
              />
              <button
                onClick={fetchDataFromAPI}
                disabled={loading || !apiUrl}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 rounded font-semibold transition-colors"
              >
                {loading ? '⏳' : '🔄'}
              </button>
            </div>
            {error && (
              <div className="mt-2 p-2 bg-red-900 text-red-200 rounded text-sm">
                ⚠️ {error}
              </div>
            )}
          </div>
        )}

        {/* Switch orientation */}
        <div className="mb-4 flex items-center gap-3 bg-gray-700 p-3 rounded-lg">
          <span className="font-semibold">Orientation:</span>
          <button
            onClick={() => setUseCalculated(!useCalculated)}
            className={`relative inline-flex h-8 w-16 items-center rounded-full transition-colors ${
              useCalculated ? 'bg-green-500' : 'bg-blue-500'
            }`}
          >
            <span
              className={`inline-block h-6 w-6 transform rounded-full bg-white transition-transform ${
                useCalculated ? 'translate-x-9' : 'translate-x-1'
              }`}
            />
          </button>
          <span className="text-sm">
            {useCalculated ? '🧮 Calculé' : '📊 JSON'}
          </span>
        </div>

        {/* Switch rotation automatique */}
        <div className="mb-4 flex items-center gap-3 bg-gray-700 p-3 rounded-lg">
          <span className="font-semibold">Rotation:</span>
          <button
            onClick={() => setAutoRotate(!autoRotate)}
            className={`relative inline-flex h-8 w-16 items-center rounded-full transition-colors ${
              autoRotate ? 'bg-orange-500' : 'bg-gray-500'
            }`}
          >
            <span
              className={`inline-block h-6 w-6 transform rounded-full bg-white transition-transform ${
                autoRotate ? 'translate-x-9' : 'translate-x-1'
              }`}
            />
          </button>
          <span className="text-sm">
            {autoRotate ? '🔄 Auto' : '🖱️ Manuel'}
          </span>
        </div>

        {selectedMobile && (
          <div className="grid grid-cols-1 gap-3 text-sm">
            <div className="bg-gray-700 p-3 rounded">
              <span className="text-gray-400">Appareil:</span>
              <div className="font-semibold">{selectedMobile.device.manufacturer} {selectedMobile.device.model}</div>
            </div>
            <div className="bg-gray-700 p-3 rounded">
              <span className="text-gray-400">Position GPS:</span>
              <div className="font-semibold">{selectedMobile.gps.latitude.toFixed(6)}°N, {selectedMobile.gps.longitude.toFixed(6)}°E</div>
            </div>
            <div className="bg-gray-700 p-3 rounded">
              <span className="text-gray-400">Altitude:</span>
              <div className="font-semibold">{selectedMobile.gps.altitude_api}m</div>
            </div>
            <div className="bg-gray-700 p-3 rounded">
              <span className="text-gray-400">Batterie:</span>
              <div className="font-semibold">{selectedMobile.battery.level}%</div>
            </div>
            <div className={!useCalculated ? 'bg-blue-900 p-3 rounded' : 'bg-gray-700 p-3 rounded'}>
              <span className="text-gray-400">Roll (JSON):</span>
              <div className="font-semibold text-green-400">{selectedMobile.orientation.roll.toFixed(1)}°</div>
            </div>
            <div className={!useCalculated ? 'bg-blue-900 p-3 rounded' : 'bg-gray-700 p-3 rounded'}>
              <span className="text-gray-400">Pitch (JSON):</span>
              <div className="font-semibold text-blue-400">{selectedMobile.orientation.pitch.toFixed(1)}°</div>
            </div>
            <div className={!useCalculated ? 'bg-blue-900 p-3 rounded' : 'bg-gray-700 p-3 rounded'}>
              <span className="text-gray-400">Yaw (JSON):</span>
              <div className="font-semibold text-red-400">{selectedMobile.orientation.yaw.toFixed(1)}°</div>
            </div>
            {calculatedOrientation && (
              <>
                <div className={useCalculated ? 'bg-green-900 p-3 rounded' : 'bg-gray-700 p-3 rounded'}>
                  <span className="text-gray-400">Roll (calculé):</span>
                  <div className="font-semibold text-green-400">{calculatedOrientation.roll.toFixed(1)}°</div>
                </div>
                <div className={useCalculated ? 'bg-green-900 p-3 rounded' : 'bg-gray-700 p-3 rounded'}>
                  <span className="text-gray-400">Pitch (calculé):</span>
                  <div className="font-semibold text-blue-400">{calculatedOrientation.pitch.toFixed(1)}°</div>
                </div>
                <div className={useCalculated ? 'bg-green-900 p-3 rounded' : 'bg-gray-700 p-3 rounded'}>
                  <span className="text-gray-400">Yaw (calculé):</span>
                  <div className="font-semibold text-red-400">{calculatedOrientation.yaw.toFixed(1)}°</div>
                </div>
              </>
            )}
            <div className="bg-gray-700 p-3 rounded">
              <span className="text-gray-400">Timestamp:</span>
              <div className="font-semibold text-xs">{new Date(selectedMobile.timestamp).toLocaleString('fr-FR')}</div>
            </div>
          </div>
        )}
      </div>
      
      {/* Panneau droit : Visualisation 3D */}
      <div className="flex-1 relative" ref={mountRef}>
        <div className="absolute top-4 right-4 bg-black bg-opacity-70 text-white p-3 rounded text-xs">
          <div className="font-bold mb-2">🖱️ Contrôles:</div>
          <div>• Clic gauche + glisser : Rotation</div>
          <div>• Molette : Zoom</div>
        </div>
        <div className="absolute bottom-4 left-4 bg-black bg-opacity-70 text-white p-3 rounded text-xs">
          <div className="mb-2 font-bold">Légende:</div>
          <div><span className="text-blue-400">🌍</span> Terre (centre)</div>
          <div><span className="text-yellow-400">📱</span> {data.length} mobile{data.length > 1 ? 's' : ''} GPS</div>
          <div className="mt-2 text-gray-300">Chaque mobile a une couleur différente</div>
        </div>
      </div>
    </div>
  );
};

export default MobileOrientationVisualization;