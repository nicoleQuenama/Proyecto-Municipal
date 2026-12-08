/** Cuántas peticiones de datos viajan a la vez: las demás esperan turno y no tapan las del propio editor. */
const MAX_AT_ONCE = 3;

const waiting: Array<() => void> = [];
let active = 0;

function next() {
  if (active >= MAX_AT_ONCE) return;
  const start = waiting.shift();
  if (!start) return;
  active++;
  start();
}

/** Pone la petición en la fila: arranca cuando hay hueco y libera el turno al terminar (bien o mal). */
export function queued<T>(task: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    waiting.push(() => {
      task()
        .then(resolve, reject)
        .finally(() => {
          active--;
          next();
        });
    });
    next();
  });
}
