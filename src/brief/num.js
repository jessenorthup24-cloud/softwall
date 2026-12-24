const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export const num = n => NUM[n] || String(n),
  Num = n => num(n)[0].toUpperCase() + num(n).slice(1);
