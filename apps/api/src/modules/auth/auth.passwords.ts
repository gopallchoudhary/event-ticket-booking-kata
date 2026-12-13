import bcrypt from "bcrypt";

export const passwords = {
  compare: (value: string, hash: string) => bcrypt.compare(value, hash),
  hash: (value: string) => bcrypt.hash(value, 12),
};
