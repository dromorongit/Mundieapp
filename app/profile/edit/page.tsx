"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import BrandHeader from "@/components/brand-header";
import Avatar from "@/components/avatar";

export default function ProfileEditPage() {
  const [authChecked, setAuthChecked] = useState(false);
  const [universities, setUniversities] = useState<{ id: string; name: string }[]>([]);
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [universityId, setUniversityId] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarError, setAvatarError] = useState("");
  const router = useRouter();

  useEffect(() => {
    let mounted = true;
    async function bootstrap() {
      try {
        const meRes = await fetch("/api/auth/me", {
          headers: { "Content-Type": "application/json" },
        });
        if (!meRes.ok) {
          router.push("/auth/login");
          return;
        }

        const profileRes = await fetch("/api/profiles/me", {
          headers: { "Content-Type": "application/json" },
        });
        if (!profileRes.ok) {
          router.push("/onboarding");
          return;
        }
        const profileData = await profileRes.json();
        if (!profileData.profile) {
          router.push("/onboarding");
          return;
        }

        const uniRes = await fetch("/api/universities", {
          headers: { "Content-Type": "application/json" },
        });
        if (uniRes.ok) {
          const uniData = await uniRes.json();
          setUniversities(uniData.universities ?? []);
        }

        if (mounted) {
          setDisplayName(profileData.profile.displayName);
          setUsername(profileData.profile.username);
          setBio(profileData.profile.bio ?? "");
          setUniversityId(profileData.profile.universityId ?? "");
          setAvatarUrl(profileData.profile.avatarUrl ?? null);
        }
      } catch {
        router.push("/onboarding");
      }
      if (mounted) {
        setAuthChecked(true);
      }
    }
    bootstrap();
    return () => {
      mounted = false;
    };
  }, [router]);

  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase())
    .slice(0, 2)
    .join("") || "M";

  async function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(jpeg|jpg|png|webp)$/i.test(file.type)) {
      setAvatarError("Avatar must be a JPEG, PNG, or WebP image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setAvatarError("Avatar must be at most 5 MB.");
      return;
    }

    setAvatarError("");
    setAvatarUploading(true);

    if (avatarPreview) {
      URL.revokeObjectURL(avatarPreview);
    }
    setAvatarPreview(URL.createObjectURL(file));

    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await fetch("/api/profiles/avatar", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
        if (!res.ok) {
          setAvatarError(data.error || "Failed to upload avatar");
          return;
        }
      setAvatarUrl(data.url ?? null);
    } catch {
      setAvatarError("Something went wrong. Try again.");
    } finally {
      setAvatarUploading(false);
    }
  }

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center">
        <p className="text-sm text-muted-foreground">Loading...</p>
      </div>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch("/api/profiles/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: displayName.trim(),
          username: username.trim().toLowerCase(),
          bio: bio.trim() || null,
          universityId: universityId === "other" ? null : universityId || null,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Failed to update profile");
        return;
      }

      router.push(`/u/${data.profile.username}`);
      router.refresh();
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "w-full rounded-lg border border-input bg-background px-4 py-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-70";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto mt-10 sm:mt-20 max-w-sm px-4 sm:px-6 lg:px-8">
        <BrandHeader />
        <div className="mt-2 flex flex-col items-center gap-2 mb-6">
          <h1 className="text-2xl font-semibold tracking-tight">
            Edit profile
          </h1>
          <p className="text-sm text-muted-foreground">
            Keep your profile up to date.
          </p>
        </div>

        <div className="mb-6 flex flex-col items-center gap-3">
          <Avatar src={avatarPreview ?? avatarUrl} initials={initials} size={48} />
          <label className="block cursor-pointer">
            <input
              id="avatar"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleAvatarChange}
              className="sr-only"
            />
            <button
              type="button"
              disabled={avatarUploading}
              className="rounded-lg border border-input bg-background px-4 py-2 text-sm shadow-sm disabled:opacity-70 disabled:cursor-not-allowed"
              style={{ minHeight: 48 }}
            >
              {avatarUploading ? "Uploading..." : "Change avatar"}
            </button>
          </label>
          {avatarError && <p className="text-sm text-destructive text-center">{avatarError}</p>}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-2">
            <label htmlFor="displayName" className="text-sm font-medium">
              Display name
            </label>
            <input
              id="displayName"
              type="text"
              autoComplete="name"
              required
              maxLength={60}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className={inputClass}
              style={{ minHeight: 48 }}
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="username" className="text-sm font-medium">
              Username
            </label>
            <input
              id="username"
              type="text"
              autoComplete="username"
              required
              minLength={3}
              maxLength={20}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className={inputClass}
              style={{ minHeight: 48 }}
            />
            <p className="text-xs text-muted-foreground">
              3–20 lowercase letters, numbers, or underscores.
            </p>
          </div>

          <div className="space-y-2">
            <label htmlFor="bio" className="text-sm font-medium">
              Bio
            </label>
            <textarea
              id="bio"
              rows={3}
              maxLength={160}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className={`${inputClass} resize-none`}
              style={{ minHeight: 88 }}
            />
            <p className="text-xs text-muted-foreground">
              Up to 160 characters.
            </p>
          </div>

          <div className="space-y-2">
            <label htmlFor="universityId" className="text-sm font-medium">
              University
            </label>
            <select
              id="universityId"
              value={universityId}
              onChange={(e) => setUniversityId(e.target.value)}
              className={inputClass}
              style={{ minHeight: 48 }}
            >
              <option value="">Select your university</option>
              {universities.map((uni) => (
                <option key={uni.id} value={uni.id}>
                  {uni.name}
                </option>
              ))}
              <option value="other">Other / not listed</option>
            </select>
          </div>

          {error && <p className="text-sm text-destructive text-center">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 rounded-lg border border-transparent bg-primary px-4 py-3 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90 transition-colors disabled:opacity-70 disabled:cursor-not-allowed"
            style={{ minHeight: 48 }}
          >
            {loading ? "Saving..." : "Save changes"}
          </button>
        </form>
      </div>
    </div>
  );
}
