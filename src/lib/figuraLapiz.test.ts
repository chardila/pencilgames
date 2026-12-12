import { describe, expect, it } from 'vitest';
import { calcularPose, dibujarFigura, type EstadoFigura, type Pose } from './figuraLapiz';

const base: EstadoFigura = {
  enSuelo: true,
  vx: 0,
  vy: 0,
  mira: 1,
  aplastado: 0,
  tGolpeMs: 9999,
};
const con = (c: Partial<EstadoFigura>): EstadoFigura => ({ ...base, ...c });

describe('calcularPose', () => {
  it('parado: pies en el suelo y cabeza muy arriba', () => {
    const p = calcularPose(base, 0);
    expect(p.pieI.y).toBe(0);
    expect(p.pieD.y).toBe(0);
    expect(p.cabeza.y).toBeLessThan(-0.7);
  });

  it('aplastado baja la cabeza y mantiene los pies en el suelo', () => {
    const a = calcularPose(con({ aplastado: 1 }), 0);
    const b = calcularPose(base, 0);
    expect(a.cabeza.y).toBeGreaterThan(b.cabeza.y);
    expect(a.pieI.y).toBe(0);
    expect(a.pieD.y).toBe(0);
  });

  it('en el aire: pies despegados y rodillas más arriba que parado', () => {
    const aire = calcularPose(con({ enSuelo: false }), 0);
    const suelo = calcularPose(base, 0);
    expect(aire.pieI.y).toBeLessThan(0);
    expect(aire.pieD.y).toBeLessThan(0);
    expect(aire.rodillaI.y).toBeLessThan(suelo.rodillaI.y);
  });

  it('subiendo: manos sobre el cuello; cayendo: bajo el cuello', () => {
    const sube = calcularPose(con({ enSuelo: false, vy: -1 }), 0);
    const cae = calcularPose(con({ enSuelo: false, vy: 1 }), 0);
    expect(sube.manoI.y).toBeLessThan(sube.cuello.y);
    expect(sube.manoD.y).toBeLessThan(sube.cuello.y);
    expect(cae.manoI.y).toBeGreaterThan(cae.cuello.y);
    expect(cae.manoD.y).toBeGreaterThan(cae.cuello.y);
  });

  it('tras un golpe (<200 ms) las manos van sobre la cabeza, incluso cayendo', () => {
    const p = calcularPose(con({ enSuelo: false, vy: 1, tGolpeMs: 50 }), 0);
    expect(p.manoI.y).toBeLessThan(p.cabeza.y);
    expect(p.manoD.y).toBeLessThan(p.cabeza.y);
    const tarde = calcularPose(con({ enSuelo: false, vy: 1, tGolpeMs: 400 }), 0);
    expect(tarde.manoI.y).toBeGreaterThan(tarde.cuello.y);
  });

  it('corriendo, la zancada separa los pies según la fase', () => {
    const e = con({ vx: 0.9 });
    const quieto = calcularPose(e, 0);
    const medio = calcularPose(e, Math.PI / 2);
    expect(quieto.pieI.x).toBeCloseTo(quieto.pieD.x, 5);
    expect(Math.abs(medio.pieI.x - medio.pieD.x)).toBeGreaterThan(0.1);
  });

  it('mira -1 espeja en x la pose de mira 1', () => {
    const d = calcularPose(base, 0);
    const i = calcularPose(con({ mira: -1 }), 0);
    expect(i.pieD.x).toBeCloseTo(-d.pieD.x, 5);
    expect(i.manoI.x).toBeCloseTo(-d.manoI.x, 5);
    expect(i.cabeza.y).toBe(d.cabeza.y);
  });

  it('es determinista y no muta la entrada', () => {
    const e = Object.freeze(con({ vx: 0.5 }));
    expect(calcularPose(e, 1)).toEqual(calcularPose(e, 1));
  });
});

const puntos = (p: Pose) => [p.cabeza, p.cuello, p.cintura, p.rodillaI, p.pieI, p.rodillaD, p.pieD, p.codoI, p.manoI, p.codoD, p.manoD];
const sinNaN = (p: Pose): boolean => puntos(p).every(q => Number.isFinite(q.x) && Number.isFinite(q.y));

describe('acciones', () => {
  it('hachazo: arriba al empezar, abajo y adelante al impactar, a media altura al recuperarse', () => {
    const ini = calcularPose(base, 0, { tipo: 'hachazo', progreso: 0 });
    expect(ini.manoD.y).toBeLessThan(ini.cabeza.y);
    const imp = calcularPose(base, 0, { tipo: 'hachazo', progreso: 0.5 });
    expect(imp.manoD.y).toBeGreaterThan(imp.cuello.y);
    expect(imp.hacha!.filo.y).toBeGreaterThan(imp.hacha!.mango.y);
    expect(imp.hacha!.filo.x).toBeGreaterThan(0);
    const fin = calcularPose(base, 0, { tipo: 'hachazo', progreso: 1 });
    expect(fin.manoD.y).toBeGreaterThan(ini.manoD.y);
    expect(fin.manoD.y).toBeLessThan(imp.manoD.y);
  });

  it('hachazo: el mango sale de la mano, sin NaN, y mira -1 espeja el filo', () => {
    for (let i = 0; i <= 10; i++) {
      const p = calcularPose(base, 0, { tipo: 'hachazo', progreso: i / 10 });
      expect(sinNaN(p)).toBe(true);
      expect(Math.abs(p.hacha!.mango.x - p.manoD.x)).toBeLessThan(1e-9);
      expect(Math.abs(p.hacha!.mango.y - p.manoD.y)).toBeLessThan(1e-9);
    }
    const d = calcularPose(base, 0, { tipo: 'hachazo', progreso: 0.5 });
    const iz = calcularPose(con({ mira: -1 }), 0, { tipo: 'hachazo', progreso: 0.5 });
    expect(iz.hacha!.filo.x).toBeCloseTo(-d.hacha!.filo.x, 5);
  });

  it('sin hachazo no hay hacha', () => {
    expect(calcularPose(base, 0).hacha).toBeUndefined();
    expect(calcularPose(base, 0, { tipo: 'tira', esfuerzo: 1 }).hacha).toBeUndefined();
  });

  it('tropieza: se echa hacia atrás, con las manos arriba y nada bajo el suelo', () => {
    for (const mira of [1, -1] as const) {
      const p = calcularPose(con({ mira }), 0, { tipo: 'tropieza', progreso: 0.3 });
      expect(p.cuello.x * mira).toBeLessThan(p.cintura.x * mira);
      expect(p.manoI.y).toBeLessThan(p.cuello.y);
      expect(p.manoD.y).toBeLessThan(p.cuello.y);
      expect(sinNaN(p)).toBe(true);
      for (const q of puntos(p)) expect(q.y).toBeLessThanOrEqual(0);
    }
  });

  it('tira: con esfuerzo las manos van sobre la cabeza y el cuerpo se inclina atrás más que sin él', () => {
    const fuerte = calcularPose(base, 0, { tipo: 'tira', esfuerzo: 1 });
    const flojo = calcularPose(base, 0, { tipo: 'tira', esfuerzo: 0 });
    expect(fuerte.manoI.y).toBeLessThan(fuerte.cabeza.y);
    expect(fuerte.manoD.y).toBeLessThan(fuerte.cabeza.y);
    expect(fuerte.cuello.x - fuerte.cintura.x).toBeLessThan(flojo.cuello.x - flojo.cintura.x);
    expect(sinNaN(fuerte)).toBe(true);
    expect(sinNaN(calcularPose(base, 0, { tipo: 'tira', esfuerzo: 7 }))).toBe(true);
  });

  it('progresos y esfuerzos NaN o infinitos no dan NaN (también en el hacha)', () => {
    for (const v of [NaN, Infinity, -Infinity]) {
      for (const accion of [{ tipo: 'hachazo', progreso: v }, { tipo: 'tropieza', progreso: v }, { tipo: 'tira', esfuerzo: v }] as const) {
        const p = calcularPose(base, 0, accion);
        expect(sinNaN(p)).toBe(true);
        if (p.hacha) expect([p.hacha.mango, p.hacha.filo].every(q => Number.isFinite(q.x) && Number.isFinite(q.y))).toBe(true);
      }
    }
  });
});

describe('dibujarFigura', () => {
  it('usa el color recibido y traza al menos una línea', () => {
    const colores: string[] = [];
    let trazos = 0;
    const ctx = {
      set strokeStyle(v: string) {
        colores.push(v);
      },
      set fillStyle(_v: string) {},
      set lineWidth(_v: number) {},
      set lineCap(_v: string) {},
      set lineJoin(_v: string) {},
      beginPath() {},
      moveTo() {},
      lineTo() {},
      arc() {},
      stroke() {
        trazos++;
      },
      fill() {},
      save() {},
      restore() {},
    } as unknown as CanvasRenderingContext2D;
    dibujarFigura(ctx, calcularPose(base, 0), { x: 10, y: 10, escala: 100, color: 'rojo' });
    expect(colores).toContain('rojo');
    expect(trazos).toBeGreaterThan(0);
    const sinHacha = trazos;
    trazos = 0;
    dibujarFigura(ctx, calcularPose(base, 0, { tipo: 'hachazo', progreso: 0.5 }), { x: 10, y: 10, escala: 100, color: 'rojo' });
    expect(trazos).toBeGreaterThan(sinHacha);
  });
});
