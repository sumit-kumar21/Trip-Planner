import { Router, Request, Response } from "express";
import { Webhook } from "svix";
import { inngest } from "../inngest/client.js";

export const webhooksRouter = Router();

webhooksRouter.post("/clerk", async (req: Request, res: Response) => {
  try {
    const webhookSecret = process.env.CLERK_WEBHOOK_SECRET;

    let event: any = req.body;

    // If webhook secret is configured, verify signature using Svix
    if (webhookSecret) {
      const svixId = req.headers["svix-id"] as string;
      const svixTimestamp = req.headers["svix-timestamp"] as string;
      const svixSignature = req.headers["svix-signature"] as string;

      if (!svixId || !svixTimestamp || !svixSignature) {
        console.warn("⚠️ [Clerk Webhook] Missing svix headers");
        return res.status(400).json({ error: "Missing svix verification headers" });
      }

      try {
        const wh = new Webhook(webhookSecret);
        const payloadString = (req as any).rawBody
          ? (req as any).rawBody.toString("utf8")
          : JSON.stringify(req.body);
        event = wh.verify(payloadString, {
          "svix-id": svixId,
          "svix-timestamp": svixTimestamp,
          "svix-signature": svixSignature,
        });
      } catch (err: any) {
        console.error("❌ [Clerk Webhook] Signature verification failed:", err.message);
        return res.status(400).json({ error: "Invalid webhook signature" });
      }
    } else {
      console.log("ℹ️ [Clerk Webhook] CLERK_WEBHOOK_SECRET not set, proceeding without signature verification (dev mode)");
    }

    const eventType = event.type;
    console.log(`🔔 [Clerk Webhook] Received event: ${eventType}`);

    if (eventType === "user.created" || eventType === "user.updated") {
      const userData = event.data;
      const clerkId = userData.id;
      const email =
        userData.email_addresses?.find((e: any) => e.id === userData.primary_email_address_id)?.email_address ||
        userData.email_addresses?.[0]?.email_address ||
        null;
      const name =
        [userData.first_name, userData.last_name].filter(Boolean).join(" ") ||
        userData.username ||
        (email ? email.split("@")[0] : null);
      const avatarUrl = userData.image_url || userData.profile_image_url || null;

      const inngestEventName = eventType === "user.created" ? "clerk/user.created" : "clerk/user.updated";
      console.log(`🚀 [Clerk Webhook] Dispatching ${inngestEventName} for user: ${clerkId} (${email})`);

      await inngest.send({
        name: inngestEventName,
        data: {
          clerkId,
          email,
          name,
          avatarUrl,
          raw: userData,
        },
      });

      return res.status(200).json({
        success: true,
        message: `Inngest job triggered for ${eventType}`,
        clerkId,
      });
    }

    if (eventType === "user.deleted") {
      const clerkId = event.data?.id;
      console.log(`🗑️ [Clerk Webhook] Dispatching clerk/user.deleted for user: ${clerkId}`);

      await inngest.send({
        name: "clerk/user.deleted",
        data: {
          clerkId,
          raw: event.data,
        },
      });

      return res.status(200).json({
        success: true,
        message: `Inngest job triggered for user.deleted`,
        clerkId,
      });
    }

    return res.status(200).json({ received: true, ignored: eventType });
  } catch (error: any) {
    console.error("❌ [Clerk Webhook] Error handling webhook:", error);
    return res.status(500).json({ error: "Internal server error", message: error.message });
  }
});
