import { checkLogin, createToken } from "@/lib/auth";
import { ApiError, body, route } from "@/lib/http";
import { loginSchema } from "@/lib/validation";

/** POST /api/auth/login { email, password, remember } → { token, user } */
export const POST = route(
  async (req) => {
    const { email, password, remember } = await body(req, loginSchema);
    const user = await checkLogin(email, password);
    if (!user) throw new ApiError(401, "Invalid email or password.");
    return { token: await createToken(user, !!remember), user };
  },
  { auth: false },
);
