const zones = [
  { id: 'zone1', name: 'Margalla Hills National Park', color: '#4a7a4a', center: { lat: 33.74, lng: 73.07 }, bounds: [[33.73, 73.06], [33.75, 73.08]] },
  { id: 'zone2', name: 'Chitral Gol National Park', color: '#3a6a3a', center: { lat: 35.90, lng: 71.79 }, bounds: [[35.89, 71.78], [35.91, 71.80]] },
  { id: 'zone3', name: 'Khunjerab National Park', color: '#3a6a8a', center: { lat: 36.85, lng: 75.42 }, bounds: [[36.84, 75.41], [36.86, 75.43]] },
  { id: 'zone4', name: 'Deosai National Park', color: '#5a8a3a', center: { lat: 35.02, lng: 75.42 }, bounds: [[35.01, 75.41], [35.03, 75.43]] },
  { id: 'zone5', name: 'Kirthar National Park', color: '#8a5a3a', center: { lat: 25.50, lng: 67.10 }, bounds: [[25.49, 67.09], [25.51, 67.11]] },
  { id: 'zone6', name: 'Lal Suhanra National Park', color: '#7a7a4a', center: { lat: 29.30, lng: 71.90 }, bounds: [[29.29, 71.89], [29.31, 71.91]] },
  { id: 'zone7', name: 'Karachi Zoo', color: '#2f8f83', center: { lat: 24.876228, lng: 67.023203 }, bounds: [[24.8747, 67.0213], [24.8778, 67.0251]] },
  { id: 'zone8', name: 'Quaid-i-Azam University (QAU)', color: '#5487b8', center: { lat: 33.7479, lng: 73.1376 }, bounds: [[33.7415, 73.1285], [33.7545, 73.1475]] },
];

const now = new Date();
const timestamp = (minutesAgo) => new Date(now.getTime() - minutesAgo * 60_000).toISOString();

const animals = [
  { id: 'PUNJ-001', species: 'Punjab Urial', name: 'Punjab Urial', breed: 'Punjab urial', gender: 'Female', age: 5, weight: 38, zoneId: 'zone1', lat: 33.74, lng: 73.07, behavior: 'GRAZING', health: 'HEALTHY', temp: 38.6, hr: 72, speed: 0.8, targetLat: 33.741, targetLng: 73.071 },
  { id: 'MARK-001', species: 'Markhor', name: 'Markhor', breed: 'Kashmir markhor', gender: 'Male', age: 6, weight: 85, zoneId: 'zone2', lat: 35.90, lng: 71.79, behavior: 'GRAZING', health: 'HEALTHY', temp: 38.2, hr: 68, speed: 0.9, targetLat: 35.901, targetLng: 71.791 },
  { id: 'SNOW-001', species: 'Snow Leopard', name: 'Snow Leopard', breed: 'Himalayan snow leopard', gender: 'Female', age: 4, weight: 38, zoneId: 'zone3', lat: 36.85, lng: 75.42, behavior: 'RESTING', health: 'HEALTHY', temp: 38.7, hr: 84, speed: 1.2, targetLat: 36.851, targetLng: 75.421 },
  { id: 'HIMA-001', species: 'Himalayan Brown Bear', name: 'Himalayan Brown Bear', breed: 'Himalayan brown bear', gender: 'Male', age: 8, weight: 180, zoneId: 'zone4', lat: 35.02, lng: 75.42, behavior: 'RESTING', health: 'HEALTHY', temp: 37.9, hr: 58, speed: 0.6, targetLat: 35.0205, targetLng: 75.4205 },
  { id: 'SIND-001', species: 'Sindh Ibex', name: 'Sindh Ibex', breed: 'Sindh ibex', gender: 'Female', age: 4, weight: 35, zoneId: 'zone5', lat: 25.50, lng: 67.10, behavior: 'GRAZING', health: 'HEALTHY', temp: 38.5, hr: 92, speed: 1.1, targetLat: 25.501, targetLng: 67.101 },
  { id: 'CHIN-001', species: 'Chinkara', name: 'Chinkara', breed: 'Indian gazelle', gender: 'Male', age: 3, weight: 24, zoneId: 'zone6', lat: 29.30, lng: 71.90, behavior: 'WALKING', health: 'HEALTHY', temp: 38.9, hr: 78, speed: 2.0, targetLat: 29.301, targetLng: 71.901 },
  { id: 'KZ-TIGER-001', species: 'Tiger', name: 'Tiger', breed: 'Bengal tiger', gender: 'Female', age: 7, weight: 140, zoneId: 'zone7', lat: 24.87605, lng: 67.02305, behavior: 'RESTING', health: 'HEALTHY', temp: 38.2, hr: 72, speed: 0, targetLat: 24.87605, targetLng: 67.02305 },
  { id: 'KZ-LION-001', species: 'Lion', name: 'Lion', breed: 'Lion', gender: 'Male', age: 8, weight: 190, zoneId: 'zone7', lat: 24.87640, lng: 67.02335, behavior: 'RESTING', health: 'HEALTHY', temp: 38.5, hr: 68, speed: 0, targetLat: 24.87640, targetLng: 67.02335 },
  { id: 'DOG-001', species: 'Dog', name: 'Dog', breed: 'Domestic dog', gender: 'Unknown', age: 3, weight: 12, zoneId: 'zone8', lat: 33.7468, lng: 73.1365, behavior: 'RESTING', health: 'HEALTHY', temp: 38.7, hr: 88, speed: 0, targetLat: 33.7470, targetLng: 73.1367 },
  { id: 'CAT-001', species: 'Cat', name: 'Cat', breed: 'Domestic cat', gender: 'Unknown', age: 2, weight: 4, zoneId: 'zone8', lat: 33.7480, lng: 73.1382, behavior: 'RESTING', health: 'HEALTHY', temp: 38.5, hr: 150, speed: 0, targetLat: 33.7482, targetLng: 73.1384 },
  { id: 'COW-001', species: 'Cow', name: 'Cow', breed: 'Dairy cattle', gender: 'Female', age: 4, weight: 500, zoneId: 'zone8', lat: 33.7490, lng: 73.1368, behavior: 'GRAZING', health: 'HEALTHY', temp: 38.6, hr: 90, speed: 0, targetLat: 33.7492, targetLng: 73.1370 },
].map((animal) => ({ ...animal, createdAt: timestamp(60 * 24), updatedAt: timestamp(0) }));

const incidents = [
  { id: 'INC-012', type: 'Abnormal Behavior', animal: 'SNOW-001', zone: 'Khunjerab National Park', time: '2h ago', status: 'Open', description: 'Snow leopard made repeated passes near a monitored ridgeline' },
  { id: 'INC-011', type: 'Sensor Failure', animal: 'MARK-001', zone: 'Chitral Gol National Park', time: '5h ago', status: 'Open', description: 'GPS collar has not transmitted since the last field check' },
  { id: 'INC-010', type: 'Injured Animal', animal: 'PUNJ-001', zone: 'Margalla Hills National Park', time: '1d ago', status: 'Resolved', description: 'Minor hoof injury assessed by the field veterinarian' },
  { id: 'INC-009', type: 'Human-Wildlife Conflict', animal: 'SIND-001', zone: 'Kirthar National Park', time: '2d ago', status: 'Resolved', description: 'Ibex tracks found near a livestock grazing boundary' },
  { id: 'INC-008', type: 'Environmental Hazard', animal: null, zone: 'Deosai National Park', time: '3d ago', status: 'Resolved', description: 'Seasonal stream crossing blocked by debris' },
];

const tasks = [
  { id: 1, title: 'Check alpine camera trap', zone: 'Khunjerab National Park', priority: 'low', meta: 'Completed at 08:30 AM', done: true },
  { id: 2, title: 'Review urial health observation — PUNJ-001', zone: 'Margalla Hills National Park', priority: 'low', meta: 'Completed at 09:15 AM', done: true },
  { id: 3, title: 'Investigate snow leopard movement — SNOW-001', zone: 'Khunjerab National Park', priority: 'high', meta: 'Due 12:00 PM', done: false },
  { id: 4, title: 'Inspect GPS collar — MARK-001', zone: 'Chitral Gol National Park', priority: 'high', meta: 'Due 2:00 PM', done: false },
  { id: 5, title: 'Survey ibex near grazing boundary', zone: 'Kirthar National Park', priority: 'medium', meta: 'Due 3:30 PM', done: false },
  { id: 6, title: 'Check seasonal stream crossing', zone: 'Deosai National Park', priority: 'medium', meta: 'Due 4:00 PM', done: false },
  { id: 7, title: 'Wildlife camera-trap review — evening shift', zone: 'All protected areas', priority: 'low', meta: 'Due 6:00 PM', done: false },
];

const devices = [
  { id: 'GPS-P001', animal: 'PUNJ-001', type: 'GPS Collar', battery: 85, signal: 'Good', status: 'Online', lastSeen: '10:42 AM' },
  { id: 'GPS-M001', animal: 'MARK-001', type: 'GPS Collar', battery: 41, signal: 'Weak', status: 'Warning', lastSeen: '09:38 AM' },
  { id: 'GPS-S001', animal: 'SNOW-001', type: 'GPS Collar', battery: 15, signal: 'Good', status: 'Low Battery', lastSeen: '10:15 AM' },
  { id: 'GPS-H001', animal: 'HIMA-001', type: 'GPS Collar', battery: 62, signal: 'Good', status: 'Online', lastSeen: '10:41 AM' },
  { id: 'GPS-I001', animal: 'SIND-001', type: 'GPS Collar', battery: 78, signal: 'Good', status: 'Online', lastSeen: '10:42 AM' },
  { id: 'GPS-C001', animal: 'CHIN-001', type: 'GPS Collar', battery: 79, signal: 'Good', status: 'Online', lastSeen: '10:41 AM' },
  { id: 'CAM-Z001', animal: null, type: 'Camera Trap', battery: 92, signal: 'Good', status: 'Online', lastSeen: '10:42 AM' },
  { id: 'ENV-A001', animal: null, type: 'Environmental', battery: 100, signal: 'Good', status: 'Online', lastSeen: '10:42 AM' },
];

const users = [
  { id: 1, name: 'Admin User', email: 'admin@wildlifehaven.org', role: 'Admin', status: 'Active', lastLogin: '10:42 AM' },
  { id: 2, name: 'Ranger Ahmed', email: 'a.ranger@wildlifehaven.org', role: 'Data Entry Operator', status: 'Active', lastLogin: '10:41 AM' },
  { id: 3, name: 'Dr. Sarah Chen', email: 's.chen@research.org', role: 'Researcher', status: 'Active', lastLogin: '09:38 AM' },
  { id: 4, name: 'Dr. Ali Raza', email: 'a.raza@wildlifehaven.org', role: 'Government Official', status: 'Active', lastLogin: '07:01 AM' },
  { id: 5, name: 'Zainab Noor', email: 'z.noor@wildlifehaven.org', role: 'Developer', status: 'Inactive', lastLogin: 'Yesterday' },
];

const additiveSeedIds = {
  zones: ['zone7', 'zone8'],
  animals: ['KZ-TIGER-001', 'KZ-LION-001', 'DOG-001', 'CAT-001', 'COW-001'],
};

module.exports = { additiveSeedIds, animals, devices, incidents, tasks, users, zones };
