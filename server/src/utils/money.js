// All money is stored as INTEGER PAISE (₹1 = 100 paise) so that sums are exact.
export const toPaise = (rupees) => Math.round(Number(rupees) * 100);
export const fromPaise = (paise) => paise / 100;
