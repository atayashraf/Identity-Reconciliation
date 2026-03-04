import { Router, Request, Response } from "express";
import { identifyContact } from "../services/contactService";

const router = Router();

router.post("/", async (req: Request, res: Response) => {
  try {
    const { email, phoneNumber } = req.body;

    // Validate: at least one of email or phoneNumber must be provided
    if (!email && !phoneNumber) {
      res.status(400).json({
        error: "At least one of email or phoneNumber must be provided",
      });
      return;
    }

    // Normalize inputs
    const normalizedEmail = email ? String(email).trim().toLowerCase() : null;
    const normalizedPhone = phoneNumber ? String(phoneNumber).trim() : null;

    const result = await identifyContact(normalizedEmail, normalizedPhone);

    res.status(200).json(result);
  } catch (error) {
    console.error("Error in /identify:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
