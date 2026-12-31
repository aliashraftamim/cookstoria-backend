import { Router } from "express";
import { authRoutes } from "../modules/Auth/auth.routes";
import { recipeRouters } from "../modules/Recipe/recipe.routes";
import { userOpinionRoutes } from "../modules/RecipeComments/recipeComments.routes";
import { socialConnectivityRoutes } from "../modules/socialConnection/socialConnection.routes";
import { societyRoutes } from "../modules/Societies/Society/society.routes";
import { societyPostCommentRoutes } from "../modules/Societies/SocietyComment/SocietyComment.routes";
import { upvoteDownvote } from "../modules/Societies/SocietyLike/upvoteDownvote.routes";
import { societyMemberRoutes } from "../modules/Societies/SocietyMember/societyMember.routes";
import { dmRoutes } from "../modules/DirectMessage/dm.routes";
import { chatRoutes } from "../modules/Societies/SocietyChat/chat.routes";
import { societyPostRoutes } from "../modules/Societies/SocietyPost/societyPost.routes";
import { storyReelsRoute } from "../modules/StoryReels/storyReels.routes";
import { userRoutes } from "../modules/User/user.routes";
import { marketplaceRoutes } from "../modules/Marketplace/marketplace.routes";
import { feedRoutes } from "../modules/Feed/feed.routes";

const router = Router();

const appRoutes = [
  {
    path: "/user",
    route: userRoutes,
  },
  {
    path: "/auth",
    route: authRoutes,
  },
  {
    path: "/social",
    route: socialConnectivityRoutes,
  },
  {
    path: "/recipe",
    route: recipeRouters,
  },
  {
    path: "/story",
    route: storyReelsRoute,
  },
  {
    path: "/user-opinion",
    route: userOpinionRoutes,
  },
  {
    path: "/society",
    route: societyRoutes,
  },
  {
    path: "/society-member",
    route: societyMemberRoutes,
  },
  {
    path: "/society-post",
    route: societyPostRoutes,
  },
  {
    path: "/dm",
    route: dmRoutes,
  },
  {
    path: "/society-chat",
    route: chatRoutes,
  },
  {
    path: "/society-post-comment",
    route: societyPostCommentRoutes,
  },
  {
    path: "/marketplace",
    route: marketplaceRoutes,
  },
  {
    path: "/feed",
    route: feedRoutes,
  },
  {
    path: "/upvote-downvote",
    route: upvoteDownvote,
  },
];

appRoutes.forEach((aRoute) => {
  router.use(aRoute.path, aRoute.route);
});

export default router;
