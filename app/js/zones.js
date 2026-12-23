// Avis local aux navigateurs n° 113 de 2024 (Transport Malta, 3 septembre 2024), positions WGS84.
const m = (d, v) => +(d + v / 60).toFixed(6);
const poly = (la, lo) => la.map((v, i) => [m(35 + Math.floor(v / 60), v % 60), m(14, lo[i])]);
// strict : aucune pêche. Sinon la traîne en surface est tolérée hors présence de plongeurs.
export const ZONES = [
  { name: 'Um el Faroud', strict: 1, p: poly([49.2, 49.177, 49.128, 49.067, 49.083], [26.917, 27.05, 27.174, 27.067, 26.833]) },
  { name: 'Xatt l-Aħmar', strict: 1, p: poly([61.067, 61.083, 61.042, 60.867, 60.876, 61.054], [17.194, 17.363, 17.438, 17.439, 16.983, 16.968]) },
  { name: 'Marsaskala (St. Michael, Tug 10)', strict: 1, p: poly([52.079, 52.1, 51.916, 51.858, 52.019], [34.48, 34.55, 34.642, 34.479, 34.398]) },
  { name: 'Imperial Eagle', p: poly([57.983, 57.833, 57.683, 57.833], [26.033, 26.233, 26.033, 25.85]) },
  { name: 'Ċirkewwa (Rozi, P29)', strict: 1, p: poly([59.224, 59.148, 59.299, 59.491, 59.387], [19.645, 19.555, 19.365, 19.588, 19.716]) },
  { name: 'Blenheim Bomber', p: poly([50.267, 50.117, 49.95, 50.117], [34.467, 34.667, 34.467, 34.283]) },
  { name: 'Bristol Beaufighter', p: poly([55.617, 55.467, 55.3, 55.467], [30.183, 30.367, 30.183, 29.983]) },
  { name: 'Tug 2', strict: 1, c: [m(35, 55.228), m(14, 29.927)], r: 100 },
  { name: 'P31', c: [m(35, 60.54), m(14, 19.387)], r: 200 },
  { name: 'Anadrian', c: [m(35, 56.967), m(14, 30.466)], r: 100 },
  { name: 'Barge 1', c: [m(35, 58.743), m(14, 29.606)], r: 100 },
  { name: 'Barge 2', c: [m(35, 58.684), m(14, 28.735)], r: 100 },
  { name: 'HMS Stubborn', c: [m(35, 58.958), m(14, 26.772)], r: 100 },
  { name: 'Scotscraig', c: [m(35, 57.853), m(14, 20)], r: 100 },
  { name: 'MV Pippo', c: [m(35, 59.184), m(14, 23.702)], r: 100 },
];
