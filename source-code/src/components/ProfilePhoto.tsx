import { useEffect, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { readPhoto } from "../domain/branding";
import { supabase } from "../lib/auth";
import { Note } from "./ui";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((word) => Array.from(word)[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
/** The member's photo, or their initials. */
export function MemberPhoto({
  name,
  photo,
}: {
  name: string;
  photo?: string | null;
}) {
  return photo ? <img src={photo} alt="" /> : <>{initials(name)}</>;
}

/** The member's own photo, shown to administrators in the team. */
export function ProfilePhoto({ userId, name }: { userId: string; name: string }) {
  const [photo, setPhoto] = useState<string | null>(null),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    void supabase
      ?.from("profiles")
      .select("photo")
      .eq("id", userId)
      .single()
      .then(({ data, error }) => {
        if (!alive || error) return;
        setPhoto(data.photo);
        setReady(true);
      });
    return () => {
      alive = false;
    };
  }, [userId]);
  async function save(read: () => Promise<string | null>) {
    if (!supabase) return;
    setBusy(true);
    setError("");
    try {
      const next = await read();
      const result = await supabase
        .from("profiles")
        .update({ photo: next })
        .eq("id", userId);
      if (result.error) throw Error("Снимката не се запази. Опитайте отново.");
      setPhoto(next);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (!ready) return null;
  return (
    <>
      <div className="profile-photo">
        <span className="member-photo">
          <MemberPhoto name={name} photo={photo} />
        </span>
        <label className={`button subtle logo-upload ${busy ? "disabled" : ""}`}>
          <ImagePlus size={16} /> {photo ? "Смени снимката" : "Качи снимка"}
          <input
            aria-label="Качи снимка на профила"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void save(() => readPhoto(file));
            }}
          />
        </label>
        {photo && (
          <button
            type="button"
            className="button subtle"
            disabled={busy}
            onClick={() => void save(async () => null)}
          >
            <Trash2 size={15} /> Махни
          </button>
        )}
      </div>
      <p className="micro muted">
        Виждат я администраторите на вашата фабрика.
      </p>
      {error && (
        <div role="alert">
          <Note tone="error">{error}</Note>
        </div>
      )}
    </>
  );
}
