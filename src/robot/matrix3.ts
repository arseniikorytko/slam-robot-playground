/** A 3 x 3 matrix, stored row by row. The three values are always x, y and heading. */
export type Matrix3 = number[];
export type Vector3 = [x: number, y: number, heading: number];

export function diagonal(x: number, y: number, heading: number): Matrix3 {
  return [x, 0, 0, 0, y, 0, 0, 0, heading];
}

export function addMatrices(a: Matrix3, b: Matrix3): Matrix3 {
  return a.map((value, i) => value + b[i]);
}

export function multiply(m: Matrix3, [x, y, z]: Vector3): Vector3 {
  return [
    m[0] * x + m[1] * y + m[2] * z,
    m[3] * x + m[4] * y + m[5] * z,
    m[6] * x + m[7] * y + m[8] * z,
  ];
}

export function invert(m: Matrix3): Matrix3 {
  const a = m[4] * m[8] - m[5] * m[7];
  const b = m[5] * m[6] - m[3] * m[8];
  const c = m[3] * m[7] - m[4] * m[6];
  const determinant = m[0] * a + m[1] * b + m[2] * c;
  return [
    a,
    m[2] * m[7] - m[1] * m[8],
    m[1] * m[5] - m[2] * m[4],
    b,
    m[0] * m[8] - m[2] * m[6],
    m[2] * m[3] - m[0] * m[5],
    c,
    m[1] * m[6] - m[0] * m[7],
    m[0] * m[4] - m[1] * m[3],
  ].map((value) => value / determinant);
}
