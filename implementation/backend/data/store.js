const zones = [
  { id: 'zone1', name: 'North Field', color: '#4a7a4a', center: { lat: 33.706, lng: 73.04 }, bounds: [[33.7, 73.03], [33.712, 73.05]] },
  { id: 'zone2', name: 'Forest', color: '#3a6a3a', center: { lat: 33.7, lng: 73.07 }, bounds: [[33.694, 73.06], [33.706, 73.08]] },
  { id: 'zone3', name: 'Lake Area', color: '#3a6a8a', center: { lat: 33.68, lng: 73.03 }, bounds: [[33.674, 73.02], [33.686, 73.04]] },
  { id: 'zone4', name: 'Grassland', color: '#5a8a3a', center: { lat: 33.675, lng: 73.065 }, bounds: [[33.669, 73.055], [33.681, 73.075]] },
  { id: 'zone5', name: 'Tiger Habitat', color: '#8a5a3a', center: { lat: 33.71, lng: 73.09 }, bounds: [[33.704, 73.08], [33.716, 73.1]] },
  { id: 'zone6', name: 'Elephant Habitat', color: '#7a7a4a', center: { lat: 33.665, lng: 73.08 }, bounds: [[33.659, 73.07], [33.671, 73.09]] },
];

const now = new Date();
const timestamp = (minutesAgo) => new Date(now.getTime() - minutesAgo * 60_000).toISOString();

const animals = [
  { id: 'COW-001', species: 'Cow', name: 'Bella', breed: 'Holstein Friesian', gender: 'Female', age: 5, weight: 480, zoneId: 'zone2', lat: 33.7, lng: 73.07, behavior: 'GRAZING', health: 'HEALTHY', temp: 38.6, hr: 72, speed: 1.4, targetLat: 33.701, targetLng: 73.071 },
  { id: 'COW-002', species: 'Cow', name: 'Daisy', breed: 'Jersey', gender: 'Female', age: 4, weight: 450, zoneId: 'zone1', lat: 33.705, lng: 73.04, behavior: 'RESTING', health: 'HEALTHY', temp: 38.2, hr: 68, speed: 0.6, targetLat: 33.7055, targetLng: 73.0405 },
  { id: 'DEER-001', species: 'Deer', name: 'Fawn', breed: 'White-tailed', gender: 'Female', age: 3, weight: 68, zoneId: 'zone1', lat: 33.707, lng: 73.045, behavior: 'WALKING', health: 'HEALTHY', temp: 38.7, hr: 84, speed: 2.1, targetLat: 33.708, targetLng: 73.046 },
  { id: 'BEAR-001', species: 'Bear', name: 'Grizzly', breed: 'Brown Bear', gender: 'Male', age: 7, weight: 320, zoneId: 'zone3', lat: 33.68, lng: 73.03, behavior: 'RESTING', health: 'HEALTHY', temp: 37.9, hr: 58, speed: 0.6, targetLat: 33.6805, targetLng: 73.0305 },
  { id: 'WOLF-001', species: 'Wolf', name: 'Luna', breed: 'Gray Wolf', gender: 'Female', age: 4, weight: 42, zoneId: 'zone4', lat: 33.675, lng: 73.065, behavior: 'WALKING', health: 'HEALTHY', temp: 38.5, hr: 92, speed: 3.2, targetLat: 33.676, targetLng: 73.066 },
  { id: 'TIGER-001', species: 'Tiger', name: 'Shere', breed: 'Bengal', gender: 'Male', age: 6, weight: 220, zoneId: 'zone5', lat: 33.71, lng: 73.09, behavior: 'WALKING', health: 'HEALTHY', temp: 38.9, hr: 78, speed: 2.8, targetLat: 33.711, targetLng: 73.091 },
].map((animal) => ({ ...animal, createdAt: timestamp(60 * 24), updatedAt: timestamp(0) }));

const incidents = [
  { id: 'INC-012', type: 'Abnormal Behavior', animal: 'TIGER-001', zone: 'Tiger Habitat', time: '2h ago', status: 'Open', description: 'Tiger pacing in circles near eastern boundary' },
  { id: 'INC-011', type: 'Sensor Failure', animal: 'WOLF-001', zone: 'Grassland', time: '5h ago', status: 'Open', description: 'GPS collar not transmitting' },
  { id: 'INC-010', type: 'Injured Animal', animal: 'DEER-001', zone: 'Forest', time: '1d ago', status: 'Resolved', description: 'Minor leg injury, treated by vet' },
  { id: 'INC-009', type: 'Human-Wildlife Conflict', animal: 'BEAR-001', zone: 'Lake Area', time: '2d ago', status: 'Resolved', description: 'Bear approached nearby village' },
  { id: 'INC-008', type: 'Environmental Hazard', animal: null, zone: 'North Field', time: '3d ago', status: 'Resolved', description: 'Fallen tree blocking path' },
];

const tasks = [
  { id: 1, title: 'Check water station at Zone 3', zone: 'Zone 3', priority: 'low', meta: 'Completed at 08:30 AM', done: true },
  { id: 2, title: 'Vaccination checkup — COW-001', zone: 'Zone 2', priority: 'low', meta: 'Completed at 09:15 AM', done: true },
  { id: 3, title: 'Investigate TIGER-001 abnormal behavior', zone: 'Zone 5', priority: 'high', meta: 'Zone 5 · Due 12:00 PM', done: false },
  { id: 4, title: 'Replace faulty sensor on WOLF-001', zone: 'Zone 4', priority: 'high', meta: 'Zone 4 · Due 2:00 PM', done: false },
  { id: 5, title: 'Feed supplement for elephants', zone: 'Zone 6', priority: 'medium', meta: 'Zone 6 · Due 3:30 PM', done: false },
  { id: 6, title: 'Boundary fence inspection — North side', zone: 'Zone 1', priority: 'medium', meta: 'Zones 1-2 · Due 4:00 PM', done: false },
  { id: 7, title: 'Wildlife count log — evening shift', zone: 'All', priority: 'low', meta: 'All zones · Due 6:00 PM', done: false },
];

const devices = [
  { id: 'GPS-C001', animal: 'COW-001', type: 'GPS Collar', battery: 85, signal: 'Good', status: 'Online', lastSeen: '10:42 AM' },
  { id: 'GPS-C002', animal: 'COW-002', type: 'GPS Collar', battery: 62, signal: 'Good', status: 'Online', lastSeen: '10:41 AM' },
  { id: 'GPS-D001', animal: 'DEER-001', type: 'GPS Collar', battery: 78, signal: 'Good', status: 'Online', lastSeen: '10:42 AM' },
  { id: 'GPS-W001', animal: 'WOLF-001', type: 'GPS Collar', battery: 41, signal: 'Weak', status: 'Warning', lastSeen: '09:38 AM' },
  { id: 'CAM-Z001', animal: null, type: 'Camera Trap', battery: 92, signal: 'Good', status: 'Online', lastSeen: '10:42 AM' },
  { id: 'HT-C001', animal: 'COW-001', type: 'Health Sensor', battery: 79, signal: 'Good', status: 'Online', lastSeen: '10:41 AM' },
  { id: 'ENV-A001', animal: null, type: 'Environmental', battery: 100, signal: 'Good', status: 'Online', lastSeen: '10:42 AM' },
  { id: 'GPS-T001', animal: 'TIGER-001', type: 'GPS Collar', battery: 15, signal: 'Good', status: 'Low Battery', lastSeen: '10:15 AM' },
];

const users = [
  { id: 1, name: 'Admin User', email: 'admin@wildlifehaven.org', role: 'Admin', status: 'Active', lastLogin: '10:42 AM' },
  { id: 2, name: 'Ranger Ahmed', email: 'a.ranger@wildlifehaven.org', role: 'Data Entry Operator', status: 'Active', lastLogin: '10:41 AM' },
  { id: 3, name: 'Dr. Sarah Chen', email: 's.chen@research.org', role: 'Researcher', status: 'Active', lastLogin: '09:38 AM' },
  { id: 4, name: 'Dr. Ali Raza', email: 'a.raza@wildlifehaven.org', role: 'Government Official', status: 'Active', lastLogin: '07:01 AM' },
  { id: 5, name: 'Zainab Noor', email: 'z.noor@wildlifehaven.org', role: 'Developer', status: 'Inactive', lastLogin: 'Yesterday' },
];

module.exports = { animals, devices, incidents, tasks, users, zones };
