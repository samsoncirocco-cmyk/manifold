'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';

interface ModelViewerProps {
  modelUrl: string;
  label: string;
}

export function ModelViewer({ modelUrl, label }: ModelViewerProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState('STL preview loading');

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let isDisposed = false;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x07090c);

    const camera = new THREE.PerspectiveCamera(38, host.clientWidth / host.clientHeight, 0.1, 5000);
    camera.position.set(0, 130, 360);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.shadowMap.enabled = true;
    host.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 1.1;
    controls.minDistance = 80;
    controls.maxDistance = 900;

    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(170, 240, 220);
    scene.add(key);
    scene.add(new THREE.AmbientLight(0x7fb5ff, 0.65));

    const rim = new THREE.DirectionalLight(0x2f7df6, 1.4);
    rim.position.set(-220, 120, -180);
    scene.add(rim);

    const grid = new THREE.GridHelper(260, 10, 0x2f7df6, 0x2a3442);
    grid.position.y = -95;
    scene.add(grid);

    const loader = new STLLoader();
    let mesh: THREE.Mesh | null = null;
    let frameId = 0;

    loader.load(
      modelUrl,
      (geometry) => {
        if (isDisposed) return;

        geometry.computeBoundingBox();
        geometry.computeVertexNormals();
        const box = geometry.boundingBox;
        if (!box) {
          setStatus('STL loaded, but bounds were unavailable.');
          return;
        }

        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        geometry.translate(-center.x, -center.y, -center.z);

        const scale = 210 / Math.max(size.x, size.y, size.z);
        geometry.scale(scale, scale, scale);
        geometry.rotateX(-Math.PI / 2);

        const material = new THREE.MeshStandardMaterial({
          color: 0xd9e6f7,
          roughness: 0.44,
          metalness: 0.18,
        });
        mesh = new THREE.Mesh(geometry, material);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        scene.add(mesh);

        setStatus('STL preview ready');
      },
      undefined,
      () => {
        if (!isDisposed) setStatus('STL preview failed');
      }
    );

    function resize() {
      if (!host) return;
      const width = host.clientWidth;
      const height = host.clientHeight;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    }

    function animate() {
      controls.update();
      renderer.render(scene, camera);
      frameId = requestAnimationFrame(animate);
    }

    const observer = new ResizeObserver(resize);
    observer.observe(host);
    animate();

    return () => {
      isDisposed = true;
      cancelAnimationFrame(frameId);
      observer.disconnect();
      controls.dispose();
      renderer.dispose();
      mesh?.geometry.dispose();
      const material = mesh?.material;
      if (material && !Array.isArray(material)) material.dispose();
      renderer.domElement.remove();
    };
  }, [modelUrl]);

  return (
    <div className="model-viewer-shell">
      <div ref={hostRef} className="model-viewer-canvas" aria-label={label} />
      <div className="model-viewer-status">{status}</div>
    </div>
  );
}
