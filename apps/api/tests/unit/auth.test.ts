import { expect, it } from "vitest";
import bcrypt from "bcrypt";
import { passwords } from "../../src/passwords";
it("salts each password independently", async () => {
  const first = await passwords.hash("abcdefgh");
  expect(await bcrypt.compare("abcdefgh", first)).toBe(true);
  expect(bcrypt.getRounds(first)).toBe(12);
  expect(await passwords.hash("abcdefgh")).not.toBe(first);
});
