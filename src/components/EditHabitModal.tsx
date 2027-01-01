import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import {
  X,
  CalendarBlank,
  Flag,
  TextAlignLeft,
  Check,
  Trash,
} from "@phosphor-icons/react";
import { useStore, Habit } from "../store/useStore";
import { toCanonicalDifficulty, toDisplayDifficulty } from "../utils";
import { HabitIconPicker } from "./HabitIconPicker";
import { HABIT_COLORS } from "../lib/habitIcons";
import { habitService } from "../services/habitService";
import { toast } from "react-hot-toast";
import { Button, IconButton, SaveButton, type SaveState } from "./ui";
import { FloatingField } from "./ui/FloatingField";

interface EditHabitModalProps {
  habit: Habit;
  onClose: () => void;
  /** When true, scroll to and focus the notes field after the modal opens. */
  initialFocusNotes?: boolean;
}

export function EditHabitModal({ habit, onClose, initialFocusNotes = false }: EditHabitModalProps) {
  const { editHabit, deleteHabit, resetHabitEditorState } = useStore();
  const [name, setName] = useState(habit.name || "");

  const initialCategory = (() => {
    const cat = habit.category || (habit as any).type || "";
    if (cat.toLowerCase().includes("sport")) return "Sports";
    if (cat.toLowerCase().includes("stud")) return "Studies";
    if (cat.toLowerCase().includes("mind") || cat.toLowerCase().includes("focus")) return "Mind & Focus";
    if (cat.toLowerCase().includes("prod")) return "Productivity";
    if (cat.toLowerCase().includes("life")) return "Lifestyle";
    return "Health & Fitness";
  })();

  const [category, setCategory] = useState<string>(initialCategory);

  const [repeatType, setRepeatType] = useState<"every_day" | "weekdays" | "weekends" | "custom_days">(habit.repeatType || "every_day");
  const [customDays, setCustomDays] = useState<string[]>(() => {
    return Array.isArray(habit.customDays) ? habit.customDays : [];
  });
  const [difficulty, setDifficulty] = useState(toDisplayDifficulty(habit.difficulty));
  const [notes, setNotes] = useState(habit.notes || (habit as any).description || "");
  const [selectedIcon, setSelectedIcon] = useState(habit.icon || "dumbbell");
  const [selectedColor, setSelectedColor] = useState(habit.color || "emerald");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [isLoadingBackendHabit, setIsLoadingBackendHabit] = useState(true);
  const notesTextareaRef = useRef<HTMLTextAreaElement>(null);

  // Clear stale state on mount and unmount
  useEffect(() => {
    resetHabitEditorState();
    return () => {
      resetHabitEditorState();
    };
  }, [resetHabitEditorState]);

  // Request authoritative habit record from backend using habitId
  useEffect(() => {
    let isMounted = true;
    const targetId = habit?.id;
    if (!targetId) {
      setIsLoadingBackendHabit(false);
      return;
    }

    async function loadAuthoritativeHabit() {
      try {
        setIsLoadingBackendHabit(true);
        const dbHabit = await habitService.getHabit(targetId);
        if (!isMounted || !dbHabit) return;

        setName(dbHabit.name || "");
        setRepeatType(dbHabit.repeatType || "every_day");
        setCustomDays(Array.isArray(dbHabit.customDays) ? dbHabit.customDays : []);
        setDifficulty(toDisplayDifficulty(dbHabit.difficulty));

        const dbNotes = dbHabit.notes || (dbHabit as any).description || (dbHabit as any).reasonPurpose || "";
        setNotes(dbNotes);

        if (dbHabit.icon) setSelectedIcon(dbHabit.icon);
        if (dbHabit.color) {
          setSelectedColor(dbHabit.color);
        }
        if (dbHabit.category) {
          const dbCat = dbHabit.category;
          if (dbCat.toLowerCase().includes("sport")) setCategory("Sports");
          else if (dbCat.toLowerCase().includes("stud")) setCategory("Studies");
          else if (dbCat.toLowerCase().includes("mind") || dbCat.toLowerCase().includes("focus")) setCategory("Mind & Focus");
          else if (dbCat.toLowerCase().includes("prod")) setCategory("Productivity");
          else if (dbCat.toLowerCase().includes("life")) setCategory("Lifestyle");
          else setCategory("Health & Fitness");
          if (!dbHabit.color && HABIT_COLORS.some(c => c.id === dbCat.toLowerCase())) {
            setSelectedColor(dbCat.toLowerCase());
          }
        }
      } catch (err) {
        console.warn("[EditHabitModal] Failed to load fresh habit from backend:", err);
      } finally {
        if (isMounted) setIsLoadingBackendHabit(false);
      }
    }

    loadAuthoritativeHabit();
    return () => {
      isMounted = false;
    };
  }, [habit?.id]);

  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  // The note panel's Edit and Add note actions open this modal at notes.
  useEffect(() => {
    if (!mounted || !initialFocusNotes) return;
    const timer = window.setTimeout(() => {
      const field = notesTextareaRef.current;
      if (!field) return;
      field.scrollIntoView({ block: "center" });
      field.focus();
    }, 80);
    return () => window.clearTimeout(timer);
  }, [mounted, initialFocusNotes]);

  const daysOfWeek = [
    { id: "Mon", label: "M" },
    { id: "Tue", label: "T" },
    { id: "Wed", label: "W" },
    { id: "Thu", label: "T" },
    { id: "Fri", label: "F" },
    { id: "Sat", label: "S" },
    { id: "Sun", label: "S" }
  ];

  const handleToggleDay = (day: string) => {
    setCustomDays(prev => 
      prev.includes(day) 
        ? prev.filter(d => d !== day)
        : [...prev, day]
    );
  };

  const handleClose = () => {
    resetHabitEditorState();
    onClose();
  };

  // Stable reference so the Escape listener is registered exactly once.
  const handleCloseRef = useRef(handleClose);
  handleCloseRef.current = handleClose;

  // Mobile/keyboard ergonomics: Escape closes the sheet and background scroll is
  // locked while it is open (prevents the page moving behind the sheet on iOS).
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        handleCloseRef.current();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, []);


  const handleSave = async (e?: React.SyntheticEvent) => {
    if (e) e.preventDefault();
    if (isSubmitting || isDeleting) return;

    // Validate fields
    const trimmedName = name.trim();
    if (!trimmedName) {
      toast.error("Please enter a habit name.");
      return;
    }

    if (repeatType === "custom_days" && (!customDays || customDays.length === 0)) {
      toast.error("Please select at least one day for custom schedule.");
      return;
    }

    const trimmedNotes = notes.trim();
    const payload = {
      name: trimmedName,
      repeatType,
      customDays: repeatType === "custom_days" ? customDays : [],
      difficulty: toCanonicalDifficulty(difficulty),
      notes: trimmedNotes,
      description: trimmedNotes,
      icon: selectedIcon,
      category: category,
      color: selectedColor
    };

    setIsSubmitting(true);
    setSaveState("saving");

    try {
      await editHabit(habit.id, payload);
      resetHabitEditorState();
      setSaveState("done");
      toast.success("Habit updated successfully!");
      window.setTimeout(() => onClose(), 650);
      return;
    } catch (err: any) {
      console.error("Failed to update habit:", err);
      const isDuplicate =
        err?.action === "DUPLICATE_HABIT" ||
        err?.response?.data?.action === "DUPLICATE_HABIT" ||
        err?.message?.toLowerCase().includes("duplicate") ||
        err?.message?.toLowerCase().includes("already have a habit with this name");

      const errorMessage = isDuplicate
        ? "You already have a habit with this name."
        : (err?.response?.data?.error 
          || err?.response?.data?.message 
          || err?.message 
          || "Failed to update habit");
      toast.error(errorMessage);
    } finally {
      setIsSubmitting(false);
      if (saveState !== "done") setSaveState("idle");
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      await deleteHabit(habit.id);
      resetHabitEditorState();
      toast.success("Habit deleted");
      onClose();
    } catch (err: any) {
      console.error("Failed to delete habit:", err);
      const errorMessage = err?.response?.data?.error 
        || err?.response?.data?.message 
        || err?.message 
        || "Failed to delete habit";
      toast.error(errorMessage);
    } finally {
      setIsDeleting(false);
    }
  };

  const content = (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center sm:p-4">
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-bg backdrop-blur-sm"
        onClick={handleClose}
      />
      
      <motion.form
        onSubmit={handleSave}
        initial={{ y: "100%", opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: "100%", opacity: 0 }}
        transition={{ type: "spring", damping: 25, stiffness: 300 }}
        className="relative w-full max-w-lg bg-surface border border-line rounded-t-3xl sm:rounded-2xl p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-6  flex flex-col max-h-[85dvh]"
      >
        {/* Native sheet drag handle */}
        <div className="w-12 h-1 bg-surface rounded-full mx-auto mb-4 block sm:hidden shrink-0" />

        <div className="flex justify-between items-center mb-4 shrink-0">
          <div>
            <h2 className="text-xl font-bold  text-text">Edit Habit</h2>
          </div>
          <div className="flex gap-2 items-center">
            <IconButton
              type="button"
              variant="danger"
              size="sm"
              onClick={() => setShowDeleteConfirm(true)}
              disabled={isDeleting}
              aria-label={`Delete ${name || "habit"}`}
            >
              <Trash size={18} aria-hidden="true" />
            </IconButton>
            <IconButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleClose}
              aria-label="Close edit habit modal"
              className="text-text hover:text-text"
            >
              <X size={18} aria-hidden="true" />
            </IconButton>
          </div>
        </div>

        <div className="overflow-y-auto space-y-6 pb-8 scrollbar-hide flex-1">
           {/* Name */}
           <div>
             <FloatingField label="Habit name" value={name} onChange={setName} placeholder="What do you want to build?" autoFocus inputClassName="text-24 font-heavy" className="rounded-card" />
           </div>

           {/* Habit Icon & Category Picker */}
           <HabitIconPicker
             selectedIcon={selectedIcon}
             selectedColor={selectedColor}
             selectedCategory={category}
             onSelectIcon={setSelectedIcon}
             onSelectColor={setSelectedColor}
             onSelectCategory={setCategory}
           />

           {/* Repeat Schedule */}
           <div className="space-y-3">
             <div className="flex items-center gap-2 text-text">
               <CalendarBlank size={16} aria-hidden="true" />
               <span className="text-[10px]   font-bold">Repeat</span>
             </div>
             
             <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
               {(["every_day", "weekdays", "weekends", "custom_days"] as const).map(type => (
                 <button
                   type="button"
                   key={type}
                   onClick={() => setRepeatType(type)}
                   aria-pressed={repeatType === type}
                   className={`p-3 rounded-xl border text-xs font-bold transition-all ${
                     repeatType === type
                       ? 'bg-text text-bg border-line'
                       : 'bg-surface border-line text-text hover:bg-surface hover:border-line'
                   }`}
                 >
                   {type.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}
                 </button>
               ))}
             </div>

             {repeatType === "custom_days" && (
               <motion.div 
                 initial={{ opacity: 0, height: 0 }}
                 animate={{ opacity: 1, height: "auto" }}
                 className="flex justify-between gap-2 pt-2"
               >
                 {daysOfWeek.map(({ id, label }) => {
                   const isSelected = customDays.includes(id);
                   return (
                     <button
                       type="button"
                       key={id}
                       onClick={() => handleToggleDay(id)}
                       aria-label={`Toggle ${id}`}
                       aria-pressed={isSelected}
                       className={`flex-1 aspect-square rounded-full flex items-center justify-center text-xs font-bold border transition-all ${
                         isSelected 
                           ? 'bg-text text-bg border-line' 
                           : 'bg-surface border-line text-text hover:bg-surface'
                       }`}
                     >
                       {label}
                     </button>
                   );
                 })}
               </motion.div>
             )}
           </div>

           {/* Difficulty level */}
           <div className="space-y-3">
             <div className="flex items-center gap-2 text-text">
               <Flag size={16} />
               <span className="text-[10px]   font-bold">Difficulty</span>
             </div>
             <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { level: "Easy", xp: "+20 XP", badgeBg: "bg-surface border-line text-secondary" },
                  { level: "Medium", xp: "+40 XP", badgeBg: "bg-surface border-line text-secondary" },
                  { level: "Hard", xp: "+60 XP", badgeBg: "bg-accent border-accent text-accent" },
                  { level: "Elite", xp: "+80 XP", badgeBg: "bg-error/15 border-error text-error" },
                ].map(({ level, xp, badgeBg }) => {
                  const isSelected = difficulty === level;
                  return (
                    <button
                      type="button"
                      key={level}
                      onClick={() => setDifficulty(level)}
                      className={`flex flex-col items-center justify-center p-3 rounded-xl border text-xs font-bold transition-all ${
                        isSelected
                          ? 'bg-surface text-text border-line '
                          : 'bg-surface border-line text-text hover:bg-surface'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 mb-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-hover" />
                        <span>{level}</span>
                      </div>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full border ${badgeBg}`}>
                        {xp}
                      </span>
                    </button>
                  );
                })}
             </div>
           </div>

           {/* Notes */}
           <div className="space-y-3">
             <FloatingField
              label="Notes"
              multiline
              rows={3}
              value={notes}
              onChange={setNotes}
              placeholder="Why are you doing this?"
              textareaRef={notesTextareaRef}
            />
           </div>
        </div>

        <div className="mt-4 shrink-0 pt-4 border-t border-line pb-8 sm:pb-0">
          <SaveButton
            type="submit"
            state={saveState}
            fullWidth
            onClick={handleSave}
            disabled={isSubmitting || isDeleting}
            savingLabel="Saving changes..."
            doneLabel="Changes saved"
            className="min-h-12 text-17"
          >
            Save changes
          </SaveButton>
        </div>
      </motion.form>

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-bg backdrop-blur-md">
          <div className="bg-surface border border-line rounded-2xl p-6 max-w-sm w-full space-y-4  text-left">
            <h3 className="text-lg font-bold text-text ">Delete Habit?</h3>
            <p className="text-xs text-text leading-relaxed">
              Are you sure you want to delete <strong className="text-text font-medium">{habit.name}</strong>?
            </p>
            <div className="flex gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={() => setShowDeleteConfirm(false)}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                size="md"
                onClick={() => {
                  setShowDeleteConfirm(false);
                  handleDelete();
                }}
                disabled={isDeleting}
                isLoading={isDeleting}
                className="flex-1"
              >
                Delete
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (!mounted) return null;
  return createPortal(content, document.body);
}
