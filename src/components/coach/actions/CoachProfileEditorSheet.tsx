// src/components/coach/actions/CoachProfileEditorSheet.tsx

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "motion/react";
import {
  X,
  User,
  CalendarBlank,
  Heart,
  Medal,
  Star,
  Check,
  CircleNotch,
  Plus,
} from "@phosphor-icons/react";
import { useStore } from "../../../store/useStore";
import { FloatingField } from "../../ui/FloatingField";
import { userService } from "../../../services/userService";
import { VALID_GENDERS, ValidGender, normalizeGenderValue } from "../../../utils";
import { toast } from "react-hot-toast";

interface CoachProfileEditorSheetProps {
  onClose: () => void;
  onSuccess?: () => void;
}

const COMMON_HOBBIES = ["Reading", "Running", "Coding", "Meditation", "Journaling", "Weightlifting", "Cooking", "Chess"];
const COMMON_SPORTS = ["Gym", "Running", "Football", "Basketball", "Swimming", "Tennis", "Cycling", "Boxing"];

export const CoachProfileEditorSheet: React.FC<CoachProfileEditorSheetProps> = ({
  onClose,
  onSuccess,
}) => {
  const { user, refreshFromBackend } = useStore();

  const [name, setName] = useState(user?.name || "");
  const [dob, setDob] = useState(user?.dob || "");
  const [age, setAge] = useState<string>(user?.age ? String(user.age) : "");
  const [gender, setGender] = useState<string>(user?.gender || "Prefer not to say");
  
  const [hobbies, setHobbies] = useState<string[]>(() => {
    return Array.isArray(user?.hobbies) ? user.hobbies : [];
  });
  const [newHobby, setNewHobby] = useState("");

  const [favouriteSports, setFavouriteSports] = useState<string[]>(() => {
    return Array.isArray(user?.favouriteSports) ? user.favouriteSports : [];
  });
  const [newSport, setNewSport] = useState("");

  const [whyOneday, setWhyOneday] = useState(
    user?.why_oneday || user?.whyOneday || user?.reasonForJoining || ""
  );

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  const handleToggleHobby = (hobby: string) => {
    setHobbies((prev) =>
      prev.includes(hobby) ? prev.filter((h) => h !== hobby) : [...prev, hobby]
    );
  };

  const handleAddHobby = () => {
    const trimmed = newHobby.trim();
    if (trimmed && !hobbies.includes(trimmed)) {
      setHobbies((prev) => [...prev, trimmed]);
      setNewHobby("");
    }
  };

  const handleToggleSport = (sport: string) => {
    setFavouriteSports((prev) =>
      prev.includes(sport) ? prev.filter((s) => s !== sport) : [...prev, sport]
    );
  };

  const handleAddSport = () => {
    const trimmed = newSport.trim();
    if (trimmed && !favouriteSports.includes(trimmed)) {
      setFavouriteSports((prev) => [...prev, trimmed]);
      setNewSport("");
    }
  };

  const handleSave = async (e?: React.SyntheticEvent) => {
    if (e) e.preventDefault();
    if (isSubmitting) return;

    const trimmedName = name.trim();
    if (!trimmedName) {
      toast.error("Please enter your name.");
      return;
    }

    setIsSubmitting(true);

    try {
      const parsedAge = age.trim() ? parseInt(age.trim(), 10) : undefined;
      const payload = {
        name: trimmedName,
        dob: dob.trim() || undefined,
        age: isNaN(parsedAge as any) ? undefined : parsedAge,
        gender: normalizeGenderValue(gender),
        hobbies,
        favouriteSports,
        sports: favouriteSports,
        why_oneday: whyOneday.trim(),
        whyOneday: whyOneday.trim(),
        reasonForJoining: whyOneday.trim(),
      };

      console.log("[CoachProfileEditorSheet] Saving profile to backend:", payload);
      const updatedUser = await userService.updateProfile(payload);
      useStore.setState({ user: updatedUser });
      await refreshFromBackend();

      toast.success("Profile updated.");

      if (onSuccess) {
        onSuccess();
      }
      onClose();
    } catch (err: any) {
      console.error("[CoachProfileEditorSheet] Failed to update profile:", err);
      const errorMessage =
        err?.response?.data?.error?.message ||
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        err?.message ||
        "Failed to update profile";
      toast.error(errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  const content = (
    <div className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center sm:p-4 select-none">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-bg backdrop-blur-md"
        onClick={() => !isSubmitting && onClose()}
      />

      {/* Sheet / Modal */}
      <motion.form
        onSubmit={handleSave}
        initial={{ y: "100%", opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: "100%", opacity: 0 }}
        transition={{ type: "spring", damping: 25, stiffness: 300 }}
        className="relative w-full max-w-lg bg-surface border border-line rounded-t-[2rem] sm:rounded-[2rem] p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-6  flex flex-col max-h-[88dvh] overflow-hidden"
      >
        {/* Handle for mobile sheet */}
        <div className="w-12 h-1 bg-surface rounded-full mx-auto mb-4 block sm:hidden shrink-0" />

        {/* Header */}
        <div className="flex justify-between items-center mb-4 shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-heavy   text-secondary font-mono">
                PROFILE CONFIGURATION
              </span>
            </div>
            <h2 className="text-xl font-bold  text-text mt-0.5">
              Edit Athlete Profile
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="p-2 bg-surface rounded-full hover:bg-surface text-text hover:text-text transition-colors cursor-pointer disabled:opacity-40"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Fields */}
        <div className="overflow-y-auto space-y-4 pb-6 scrollbar-hide flex-1 text-xs">
          {/* Name */}
          <FloatingField label="Full Name" placeholder="Your name" value={name} onChange={setName} disabled={isSubmitting} inputClassName="text-15 font-semibold" />

          {/* Age & DOB */}
          <div className="grid grid-cols-2 gap-3">
            <FloatingField label="Age" type="number" placeholder="25" value={age} onChange={setAge} disabled={isSubmitting} inputClassName="text-13 font-semibold" />

            <FloatingField label="Date of Birth" type="date" value={dob} onChange={setDob} disabled={isSubmitting} inputClassName="text-13 font-semibold" />
          </div>

          {/* Gender */}
          <div className="space-y-1.5">
            <label className="text-[10px] font-bold   text-text">
              Gender
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {VALID_GENDERS.map((g) => {
                const isSelected = gender === g;
                return (
                  <button
                    key={g}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setGender(g)}
                    className={`p-2.5 rounded-xl border text-[11px] font-bold transition-all ${
                      isSelected
                        ? "bg-text text-bg border-line "
                        : "bg-surface border-line text-text hover:bg-surface"
                    }`}
                  >
                    {g}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Hobbies */}
          <div className="space-y-1.5">
            <label className="text-[10px] font-bold   text-text">
              Hobbies & Focus Areas
            </label>
            <div className="flex flex-wrap gap-1.5">
              {COMMON_HOBBIES.map((h) => {
                const isSelected = hobbies.includes(h);
                return (
                  <button
                    key={h}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleToggleHobby(h)}
                    className={`px-3 py-1.5 rounded-lg border text-[11px] font-medium transition-all ${
                      isSelected
                        ? "bg-surface text-secondary border-line"
                        : "bg-surface border-line text-text hover:bg-surface"
                    }`}
                  >
                    {isSelected ? `${h}` : h}
                  </button>
                );
              })}
            </div>

            {/* Custom Hobby Adder */}
            <div className="flex gap-2 pt-1">
              <FloatingField label="Add custom hobby" value={newHobby} onChange={setNewHobby} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleAddHobby(); } }} disabled={isSubmitting} className="min-w-0 flex-1" inputClassName="text-13" />
              <button
                type="button"
                onClick={handleAddHobby}
                disabled={isSubmitting || !newHobby.trim()}
                className="px-3 py-2 bg-surface hover:bg-surface rounded-lg text-xs font-bold text-text transition-colors disabled:opacity-40 flex items-center gap-1"
              >
                <Plus size={14} />
                <span>Add</span>
              </button>
            </div>
          </div>

          {/* Favourite Sports */}
          <div className="space-y-1.5">
            <label className="text-[10px] font-bold   text-text">
              Favourite Sports
            </label>
            <div className="flex flex-wrap gap-1.5">
              {COMMON_SPORTS.map((s) => {
                const isSelected = favouriteSports.includes(s);
                return (
                  <button
                    key={s}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => handleToggleSport(s)}
                    className={`px-3 py-1.5 rounded-lg border text-[11px] font-medium transition-all ${
                      isSelected
                        ? "bg-surface text-secondary border-line"
                        : "bg-surface border-line text-text hover:bg-surface"
                    }`}
                  >
                    {isSelected ? `${s}` : s}
                  </button>
                );
              })}
            </div>

            {/* Custom Sport Adder */}
            <div className="flex gap-2 pt-1">
              <FloatingField label="Add sport" value={newSport} onChange={setNewSport} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleAddSport(); } }} disabled={isSubmitting} className="min-w-0 flex-1" inputClassName="text-13" />
              <button
                type="button"
                onClick={handleAddSport}
                disabled={isSubmitting || !newSport.trim()}
                className="px-3 py-2 bg-surface hover:bg-surface rounded-lg text-xs font-bold text-text transition-colors disabled:opacity-40 flex items-center gap-1"
              >
                <Plus size={14} />
                <span>Add</span>
              </button>
            </div>
          </div>

          {/* Why OneDay */}
          <FloatingField label="Why OneDay (Your Core Reason)" multiline rows={3} placeholder="What drives your daily consistency?" value={whyOneday} onChange={setWhyOneday} disabled={isSubmitting} textareaClassName="text-13" />
        </div>

        {/* Footer */}
        <div className="mt-3 shrink-0 pt-3 border-t border-line flex gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="flex-1 bg-surface border border-line hover:bg-surface text-text font-bold py-3.5 rounded-xl text-xs   transition-all h-12 flex items-center justify-center cursor-pointer disabled:opacity-40"
          >
            Cancel
          </button>

          <button
            type="submit"
            onClick={handleSave}
            disabled={isSubmitting}
            className="flex-1 bg-text hover:bg-text text-bg font-heavy py-3.5 rounded-xl text-xs   transition-all h-12 flex items-center justify-center gap-2  cursor-pointer disabled:opacity-60"
          >
            {isSubmitting ? (
              <>
                <CircleNotch size={16} className="animate-spin text-bg stroke-[2.5]" />
                <span>Saving Profile...</span>
              </>
            ) : (
              <>
                <Check size={16} className="stroke-[2.5]" />
                <span>Save Profile</span>
              </>
            )}
          </button>
        </div>
      </motion.form>
    </div>
  );

  if (!mounted) return null;
  return createPortal(content, document.body);
};

export default CoachProfileEditorSheet;
