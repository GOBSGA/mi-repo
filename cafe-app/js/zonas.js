// Localidades de Bogotá y municipios cercanos con coordenadas aproximadas
// del centro de la zona urbana. Se usan cuando un cliente no tiene su
// ubicación exacta (pegada desde Google Maps).
const ZONAS = [
  { id: 'usaquen', nombre: 'Usaquén', lat: 4.7030, lng: -74.0300 },
  { id: 'chapinero', nombre: 'Chapinero', lat: 4.6450, lng: -74.0600 },
  { id: 'santafe', nombre: 'Santa Fe', lat: 4.6100, lng: -74.0700 },
  { id: 'sancristobal', nombre: 'San Cristóbal', lat: 4.5650, lng: -74.0850 },
  { id: 'usme', nombre: 'Usme', lat: 4.5050, lng: -74.1100 },
  { id: 'tunjuelito', nombre: 'Tunjuelito', lat: 4.5750, lng: -74.1350 },
  { id: 'bosa', nombre: 'Bosa', lat: 4.6150, lng: -74.1900 },
  { id: 'kennedy', nombre: 'Kennedy', lat: 4.6300, lng: -74.1500 },
  { id: 'fontibon', nombre: 'Fontibón', lat: 4.6700, lng: -74.1450 },
  { id: 'engativa', nombre: 'Engativá', lat: 4.7050, lng: -74.1100 },
  { id: 'suba', nombre: 'Suba', lat: 4.7400, lng: -74.0850 },
  { id: 'barriosunidos', nombre: 'Barrios Unidos', lat: 4.6700, lng: -74.0750 },
  { id: 'teusaquillo', nombre: 'Teusaquillo', lat: 4.6400, lng: -74.0850 },
  { id: 'martires', nombre: 'Los Mártires', lat: 4.6050, lng: -74.0900 },
  { id: 'antonionarino', nombre: 'Antonio Nariño', lat: 4.5900, lng: -74.1000 },
  { id: 'puentearanda', nombre: 'Puente Aranda', lat: 4.6200, lng: -74.1100 },
  { id: 'candelaria', nombre: 'La Candelaria', lat: 4.5970, lng: -74.0730 },
  { id: 'rafaeluribe', nombre: 'Rafael Uribe Uribe', lat: 4.5750, lng: -74.1150 },
  { id: 'ciudadbolivar', nombre: 'Ciudad Bolívar', lat: 4.5550, lng: -74.1500 },
  { id: 'soacha', nombre: 'Soacha', lat: 4.5800, lng: -74.2150 },
  { id: 'chia', nombre: 'Chía', lat: 4.8600, lng: -74.0600 },
  { id: 'cota', nombre: 'Cota', lat: 4.8100, lng: -74.1000 },
  { id: 'funza', nombre: 'Funza', lat: 4.7150, lng: -74.2100 },
  { id: 'mosquera', nombre: 'Mosquera', lat: 4.7050, lng: -74.2300 },
  { id: 'lacalera', nombre: 'La Calera', lat: 4.7200, lng: -73.9700 },
];
const ZONA = Object.fromEntries(ZONAS.map(z => [z.id, z]));
