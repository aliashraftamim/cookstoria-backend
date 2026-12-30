import bcrypt from "bcryptjs";
import jwt, { SignOptions } from "jsonwebtoken";

export const createToken = (
  jwtPayload: { email: string; role: string },
  secret: string,
  expiresIn: string
) => {
  return jwt.sign(jwtPayload, secret, { expiresIn: expiresIn as SignOptions["expiresIn"] });
};

export const isPasswordMatched = async (
  password: string,
  hashPassword: string
): Promise<boolean> => {
  const comparePass = await bcrypt.compare(password, hashPassword);
  return comparePass;
};
