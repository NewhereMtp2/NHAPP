// Two-step save (write the entity, then attach its cover) shared by the admin/partner
// create + edit dialogs. The order is the point: the cover is a *second* call, so once the
// entity is written the form must close even if that call fails — otherwise a failed upload
// traps the user in a dialog whose only obvious move (submit again) creates a duplicate.

import { toast } from "sonner";

import { errorMessage } from "@/lib/errors";

export async function saveThenUploadCover(opts: {
  /** Writes the entity; resolves with its id. */
  save: () => Promise<{ id: string }>;
  coverFile: File | null | undefined;
  /** Attaches the cover to the just-written entity. */
  upload: (entityId: string, file: File) => Promise<unknown>;
  /** Reset the form and close the dialog; runs as soon as the entity exists. */
  onSaved: () => void;
  savedMessage: string;
}): Promise<void> {
  let entity: { id: string };
  try {
    entity = await opts.save();
  } catch (e) {
    // Nothing was written — keep the form open so the input isn't lost.
    toast.error(errorMessage(e));
    return;
  }

  opts.onSaved();

  if (!opts.coverFile) {
    toast.success(opts.savedMessage);
    return;
  }
  try {
    await opts.upload(entity.id, opts.coverFile);
    toast.success(opts.savedMessage);
  } catch (e) {
    toast.warning(
      `${opts.savedMessage} En revanche, l'image n'a pas pu être envoyée : ${errorMessage(e)}`,
    );
  }
}
