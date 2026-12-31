import config from "../../config";
import catchAsync from "../../utils/catchAsync";
import { authServices } from "./auth.service";

const loginUser = catchAsync(async (req, res) => {
  const result = await authServices.loginUser(req.body);
  const { accessToken, refreshToken } = result;

  res.cookie("refreshToken", refreshToken, {
    secure: config.NODE_ENV === "production",
    httpOnly: true,
  });

  res.status(200).json({
    success: true,
    message: "User is logged in successfully!",
    data: {
      accessToken,
      refreshToken,
    },
  });
});

const userPasswordChange = catchAsync(async (req, res) => {
  // Only the logged-in user can change their own password.
  const result = await authServices.changePasswordIntoDB(
    String((req as any).user._id),
    req.body
  );

  res.status(200).json({
    success: true,
    message: "Password is updated successfully!",
    data: result,
  });
});

const forgatPassword = catchAsync(async (req, res) => {
  const { emailConfigured } = await authServices.requestPasswordReset(
    req.body?.email
  );
  res.status(200).json({
    success: true,
    // Honest message: never claim an email was sent when it was not.
    // Same wording either way, so account existence is not revealed.
    message: emailConfigured
      ? "If this email has an account, a reset link has been sent."
      : "Password reset by email isn't available yet, so no email was sent. Please try again later or contact the Savoria team.",
    data: null,
  });
});

const resetPassword = catchAsync(async (req, res) => {
  await authServices.resetPasswordWithToken(req.body);
  res.status(200).json({
    success: true,
    message: "Password is updated successfully!",
    data: null,
  });
});

const refreshToken = catchAsync(async (req, res) => {
  const { refreshToken } = req.cookies;
  const result = await authServices.refreshTokenToAccessToken(refreshToken);

  res.status(200).json({
    success: true,
    message: "Access token retrieved successfully!",
    data: result,
  });
});

const getAllUsers = catchAsync(async (req, res) => {
  const result = await authServices.getAllUsersFromDB();

  res.status(200).json({
    success: true,
    message: "User retrieved successfully!",
    dataLength: result.dataLength,
    premiumUser: result.premiumUser,
    premiumUserLength: result.premiumUserLength,
    data: result.user,
  });
});
const getSingleUserById = catchAsync(async (req, res) => {
  const result = await authServices.getSingleUserFromDB(req.params.id);

  res.status(200).json({
    success: true,
    message: "User retrieved successfully!",
    data: result,
  });
});

const getAllAdmin = catchAsync(async (req, res) => {
  const result = await authServices.getAllAdminFromDB();

  res.status(200).json({
    success: true,
    message: "User retrieved successfully!",
    data: result,
  });
});

export const authControllers = {
  getAllUsers,
  getSingleUserById,
  getAllAdmin,
  loginUser,
  userPasswordChange,
  forgatPassword,
  resetPassword,
  refreshToken,
};
