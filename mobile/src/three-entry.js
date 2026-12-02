'use strict';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

globalThis.THREE = THREE;
globalThis.THREE_LOADERS = { GLTFLoader, RoomEnvironment };
