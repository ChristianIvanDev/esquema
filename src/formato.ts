export function descargar(nombre: string, datos: string, tipo: string) {
  const url = URL.createObjectURL(new Blob([datos], { type: `${tipo};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
