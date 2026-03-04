import prisma from "../config/database";
import { Contact } from "../generated/prisma/client";

interface IdentifyResponse {
  contact: {
    primaryContatctId: number;
    emails: string[];
    phoneNumbers: string[];
    secondaryContactIds: number[];
  };
}

/**
 * Main identity reconciliation logic.
 *
 * 1. Find all contacts matching the given email or phone.
 * 2. Gather the full cluster (primary + all secondaries) for every match.
 * 3. If no match → create a new primary contact.
 * 4. If matches belong to one cluster → optionally create a secondary with new info.
 * 5. If matches span two clusters → merge: older primary stays, newer primary becomes secondary.
 */
export async function identifyContact(
  email: string | null,
  phoneNumber: string | null
): Promise<IdentifyResponse> {
  // ── Step 1: Find direct matches ──────────────────────────────────────────
  const matchConditions: any[] = [];
  if (email) matchConditions.push({ email });
  if (phoneNumber) matchConditions.push({ phoneNumber });

  const directMatches = await prisma.contact.findMany({
    where: {
      OR: matchConditions,
      deletedAt: null,
    },
    orderBy: { createdAt: "asc" },
  });

  // ── Case 1: No matches → create new primary ─────────────────────────────
  if (directMatches.length === 0) {
    const newContact = await prisma.contact.create({
      data: {
        email,
        phoneNumber,
        linkPrecedence: "primary",
      },
    });

    return buildResponse(newContact.id, [newContact]);
  }

  // ── Step 2: Collect all primary IDs from the matches ─────────────────────
  const primaryIds = new Set<number>();
  for (const contact of directMatches) {
    if (contact.linkPrecedence === "primary") {
      primaryIds.add(contact.id);
    } else if (contact.linkedId !== null) {
      primaryIds.add(contact.linkedId);
    }
  }

  // ── Step 3: Fetch the full cluster (all primaries + their secondaries) ──
  const allContacts = await prisma.contact.findMany({
    where: {
      OR: [
        { id: { in: Array.from(primaryIds) } },
        { linkedId: { in: Array.from(primaryIds) } },
      ],
      deletedAt: null,
    },
    orderBy: { createdAt: "asc" },
  });

  // ── Case 3: Two separate primaries need merging ──────────────────────────
  if (primaryIds.size > 1) {
    const primaries = allContacts
      .filter((c) => c.linkPrecedence === "primary")
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

    const oldestPrimary = primaries[0];
    const demotedPrimaries = primaries.slice(1);

    // Demote newer primaries → secondary linked to oldest primary
    for (const dp of demotedPrimaries) {
      await prisma.contact.update({
        where: { id: dp.id },
        data: {
          linkedId: oldestPrimary.id,
          linkPrecedence: "secondary",
        },
      });

      // Reassign their secondaries to the oldest primary
      await prisma.contact.updateMany({
        where: { linkedId: dp.id },
        data: { linkedId: oldestPrimary.id },
      });
    }

    // Re-fetch the now-unified cluster
    const mergedContacts = await prisma.contact.findMany({
      where: {
        OR: [
          { id: oldestPrimary.id },
          { linkedId: oldestPrimary.id },
        ],
        deletedAt: null,
      },
      orderBy: { createdAt: "asc" },
    });

    // Check if the incoming request carries truly new info
    const needsNewSecondary = shouldCreateSecondary(
      email,
      phoneNumber,
      mergedContacts
    );

    if (needsNewSecondary) {
      const newSecondary = await prisma.contact.create({
        data: {
          email,
          phoneNumber,
          linkedId: oldestPrimary.id,
          linkPrecedence: "secondary",
        },
      });
      mergedContacts.push(newSecondary);
    }

    return buildResponse(oldestPrimary.id, mergedContacts);
  }

  // ── Case 2: Single cluster — possibly add new secondary ─────────────────
  const primaryId = Array.from(primaryIds)[0];

  const needsNewSecondary = shouldCreateSecondary(
    email,
    phoneNumber,
    allContacts
  );

  if (needsNewSecondary) {
    const newSecondary = await prisma.contact.create({
      data: {
        email,
        phoneNumber,
        linkedId: primaryId,
        linkPrecedence: "secondary",
      },
    });
    allContacts.push(newSecondary);
  }

  return buildResponse(primaryId, allContacts);
}

/**
 * Determine if a new secondary contact should be created.
 *
 * A secondary is needed when the incoming (email, phone) pair introduces
 * genuinely new information — i.e., neither the exact email nor the exact phone
 * already exist in the cluster, OR one of them is new while the other matches.
 */
function shouldCreateSecondary(
  email: string | null,
  phoneNumber: string | null,
  contacts: Contact[]
): boolean {
  if (!email && !phoneNumber) return false;

  const existingEmails = new Set(contacts.map((c) => c.email).filter(Boolean));
  const existingPhones = new Set(
    contacts.map((c) => c.phoneNumber).filter(Boolean)
  );

  const emailExists = email ? existingEmails.has(email) : true;
  const phoneExists = phoneNumber ? existingPhones.has(phoneNumber) : true;

  // If both already exist → no new info → don't create
  if (emailExists && phoneExists) return false;

  // At least one is new → create a secondary
  return true;
}

/**
 * Build the standardised response payload from a contact cluster.
 */
function buildResponse(
  primaryId: number,
  contacts: Contact[]
): IdentifyResponse {
  // Ensure primary is first
  const primary = contacts.find((c) => c.id === primaryId)!;
  const secondaries = contacts
    .filter((c) => c.id !== primaryId)
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

  // Collect unique emails — primary's email first
  const emails: string[] = [];
  if (primary.email) emails.push(primary.email);
  for (const c of secondaries) {
    if (c.email && !emails.includes(c.email)) {
      emails.push(c.email);
    }
  }

  // Collect unique phone numbers — primary's phone first
  const phoneNumbers: string[] = [];
  if (primary.phoneNumber) phoneNumbers.push(primary.phoneNumber);
  for (const c of secondaries) {
    if (c.phoneNumber && !phoneNumbers.includes(c.phoneNumber)) {
      phoneNumbers.push(c.phoneNumber);
    }
  }

  const secondaryContactIds = secondaries.map((c) => c.id);

  return {
    contact: {
      primaryContatctId: primaryId, // intentional typo as per spec
      emails,
      phoneNumbers,
      secondaryContactIds,
    },
  };
}
