import crypto from "crypto";
import { User } from "../User/user.model";
import { Follow } from "./socialConnection.model";

/**
 * Default demo chefs so Following / Followers / suggestions are not empty
 * on first run. Seeded lazily (marketplace-foods style) by the social GET
 * endpoints via ensureDemoChefs().
 *
 * - Idempotent by email (`chef.<slug>@forkful.demo`, unique index).
 * - Password is a long crypto-random string, bcrypt-hashed by the User
 *   pre-save hook, so demo accounts are not login-able.
 * - `follows` is a deterministic graph (indexes into DEMO_CHEFS): every
 *   chef follows 3-5 others and is followed by 3-5 others. Edges are
 *   applied with $addToSet, so re-running never duplicates and never
 *   removes followers real users added later. No edges touch real users.
 */
export const DEMO_CHEFS = [
  {
    name: "Ayesha Rahman",
    slug: "ayesha.rahman",
    bio: "Dhaka home chef. Kacchi biryani and tehari are my love language.",
    color: "B45309",
    follows: [1, 2, 4, 5, 7],
  },
  {
    name: "Tanvir Hasan",
    slug: "tanvir.hasan",
    bio: "Street-food hunter — fuchka, chotpoti and jhalmuri specialist.",
    color: "0F766E",
    follows: [2, 3, 5],
  },
  {
    name: "Nusrat Akter",
    slug: "nusrat.akter",
    bio: "Pitha in winter, mishti all year. Traditional Bangladeshi sweets.",
    color: "BE185D",
    follows: [3, 4, 6, 9],
  },
  {
    name: "Arif Chowdhury",
    slug: "arif.chowdhury",
    bio: "Chattogram seafood — rupchanda, loitta shutki and crab curry.",
    color: "1D4ED8",
    follows: [4, 5, 7, 8],
  },
  {
    name: "Farhana Islam",
    slug: "farhana.islam",
    bio: "Home-style ranna: ilish, rui curry and shobji bhaji like Ammu's.",
    color: "65A30D",
    follows: [1, 5, 6, 8],
  },
  {
    name: "Rakibul Islam",
    slug: "rakibul.islam",
    bio: "Puran Dhaka tehari and kebab. Mustard oil makes everything better.",
    color: "7C2D12",
    follows: [6, 7, 9],
  },
  {
    name: "Sharmin Akter",
    slug: "sharmin.akter",
    bio: "Sylheti kitchen — satkora beef, hutki shira and sticky rice.",
    color: "6D28D9",
    follows: [0, 1, 3, 7, 8],
  },
  {
    name: "Mehedi Hasan",
    slug: "mehedi.hasan",
    bio: "Grill and kebab nights. Seekh, tikka and naan from scratch.",
    color: "B91C1C",
    follows: [1, 8, 9],
  },
  {
    name: "Priya Das",
    slug: "priya.das",
    bio: "Vegetarian Bengali thali — shukto, dhokar dalna and begun bhaja.",
    color: "15803D",
    follows: [0, 2, 5, 9],
  },
  {
    name: "Imran Hossain",
    slug: "imran.hossain",
    bio: "Bogura mishti doi and desserts. Sweet endings guaranteed.",
    color: "A16207",
    follows: [0, 1, 3, 4],
  },
];

export const DEMO_CHEF_EMAILS = DEMO_CHEFS.map(
  (chef) => `chef.${chef.slug}@forkful.demo`
);

const avatarUrl = (name: string, color: string) =>
  `https://ui-avatars.com/api/?name=${encodeURIComponent(
    name
  )}&background=${color}&color=fff&size=256&bold=true`;

// Per-process memo: after one successful ensure, later calls are free.
// On serverless cold starts the DB checks below are cheap (unique email
// index) and self-healing if an earlier run only partially seeded.
let seeded = false;
let seeding: Promise<void> | null = null;

const doSeed = async () => {
  const existing = await User.find({ email: { $in: DEMO_CHEF_EMAILS } })
    .select("_id email")
    .lean();
  const idByEmail = new Map(existing.map((u) => [u.email, u._id]));

  const missing = DEMO_CHEFS.filter(
    (chef) => !idByEmail.has(`chef.${chef.slug}@forkful.demo`)
  );

  await Promise.all(
    missing.map(async (chef) => {
      const email = `chef.${chef.slug}@forkful.demo`;
      try {
        const created = await User.create({
          username: chef.name,
          email,
          profilePicture: avatarUrl(chef.name, chef.color) as never,
          bio: chef.bio,
          role: "user",
          // Random and never stored in plain text (pre-save bcrypt hash),
          // so nobody can log in as a demo chef.
          password: crypto.randomBytes(48).toString("hex"),
        });
        idByEmail.set(email, created._id);
      } catch (err: unknown) {
        // Duplicate key = a concurrent request seeded first; re-read it.
        if ((err as { code?: number })?.code === 11000) {
          const found = await User.findOne({ email }).select("_id").lean();
          if (found) idByEmail.set(email, found._id);
        } else {
          throw err;
        }
      }
    })
  );

  const ids = DEMO_CHEFS.map((chef) =>
    idByEmail.get(`chef.${chef.slug}@forkful.demo`)
  );
  if (ids.some((id) => !id)) return; // incomplete; retry on next request

  // Invert `follows` into per-chef follower lists and upsert each
  // chef's Follow doc. $addToSet keeps it idempotent and preserves any
  // real users who followed a demo chef in the meantime.
  await Follow.bulkWrite(
    DEMO_CHEFS.map((chef, targetIdx) => {
      const followerIds = DEMO_CHEFS.flatMap((other, followerIdx) =>
        other.follows.includes(targetIdx) ? [ids[followerIdx]] : []
      );
      return {
        updateOne: {
          filter: { userId: String(ids[targetIdx]) },
          update: { $addToSet: { followers: { $each: followerIds } } },
          upsert: true,
        },
      };
    })
  );

  seeded = true;
};

/**
 * Ensure demo chefs + their follow graph exist. Never throws: a seed
 * failure must not break the request that triggered it.
 */
export const ensureDemoChefs = async (): Promise<void> => {
  if (seeded) return;
  if (!seeding) {
    seeding = doSeed()
      .catch((err) => {
        console.error("ensureDemoChefs failed:", err);
      })
      .finally(() => {
        seeding = null;
      });
  }
  await seeding;
};
