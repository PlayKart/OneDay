import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { useStore } from "../store/useStore";
import { toCanonicalDifficulty, getXpForDifficulty } from "../utils";
import { HabitIconPicker } from "./HabitIconPicker";
import { toast } from "react-hot-toast";
import { FloatingField, SaveButton, type SaveState } from "./ui";

interface CreateHabitModalProps {
  onClose: () => void;
  /** Shows an Example badge while the product tour runs on an empty account. */
  tourExample?: boolean;
}

const REPEAT_OPTIONS: Array<{
  id: "every_day" | "weekdays" | "weekends" | "custom_days";
  label: string;
}> = [
  { id: "every_day", label: "Every day" },
  { id: "weekdays", label: "Weekdays" },
  { id: "weekends", label: "Weekends" },
  { id: "custom_days", label: "My days" },
];

const DIFFICULTY_OPTIONS = ["Easy", "Medium", "Hard", "Elite"] as const;

const DAYS_OF_WEEK = [
  { id: "Mon", label: "M", name: "Monday" },
  { id: "Tue", label: "T", name: "Tuesday" },
  { id: "Wed", label: "W", name: "Wednesday" },
  { id: "Thu", label: "T", name: "Thursday" },
  { id: "Fri", label: "F", name: "Friday" },
  { id: "Sat", label: "S", name: "Saturday" },
  { id: "Sun", label: "S", name: "Sunday" },
];

export function CreateHabitModal({ onClose, tourExample = false }: CreateHabitModalProps) {
  const { addHabit } = useStore();
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>("Health & Fitness");
  const [repeatType, setRepeatType] = useState<"every_day" | "weekdays" | "weekends" | "custom_days">("every_day");
  const [customDays, setCustomDays] = useState<string[]>([]);
  const [difficulty, setDifficulty] = useState("Medium");
  const [notes, setNotes] = useState("");
  const [selectedIcon, setSelectedIcon] = useState("dumbbell");
  const [selectedColor, setSelectedColor] = useState("emerald");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [kbOffset, setKbOffset] = useState(0);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  // Keep the sticky action bar above the on-screen keyboard.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      const hidden = window.innerHeight - vv.height - vv.offsetTop;
      setKbOffset(Math.max(0, Math.round(hidden)));
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);

  // Escape closes the screen and background scroll is locked while it is open.
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  const handleToggleDay = (day: string) => {
    setCustomDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const handleSave = async (e?: React.SyntheticEvent) => {
    if (e) e.preventDefault();
    if (isSubmitting) return;

    const trimmedName = name.trim();
    if (!trimmedName) {
      toast.error("Please enter a habit name.");
      return;
    }

    if (repeatType === "custom_days" && (!customDays || customDays.length === 0)) {
      toast.error("Please select at least one day for custom schedule.");
      return;
    }

    const payload = {
      name: trimmedName,
      repeatType,
      customDays: repeatType === "custom_days" ? customDays : [],
      difficulty: toCanonicalDifficulty(difficulty),
      notes: notes.trim(),
      icon: selectedIcon,
      category: category,
      color: selectedColor,
    };

    setIsSubmitting(true);
    setSaveState("saving");

    try {
      await addHabit(payload);
      setSaveState("done");
      toast.success("Habit saved successfully!");
      window.setTimeout(() => onClose(), 650);
      return;
    } catch (err: any) {
      console.error("Failed to create habit:", err);
      const errorMessage =
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        err?.message ||
        "Failed to create habit";
      toast.error(errorMessage);
    } finally {
      setIsSubmitting(false);
      if (saveState !== "done") setSaveState("idle");
    }
  };

  const content = (
    <div className="fixed inset-0 z-[100] flex flex-col bg-bg text-text">
      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-hide">
        <div className="mx-auto w-full max-w-[560px] px-[22px] pb-8 pt-5">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-11 items-center rounded-control text-15 text-secondary transition-colors duration-200 ease-out hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Cancel
          </button>

          <form id="create-habit-form" onSubmit={handleSave} className="mt-2">
            {tourExample && (
              <span className="mb-3 inline-flex items-center rounded-full border border-accent px-2.5 py-1 text-13 font-medium text-accent">
                Example
              </span>
            )}
            <div data-tour="create-habit-name-field">
              <FloatingField
                id="create-habit-name"
                label="What will you do?"
                placeholder="Read 2 pages"
                value={name}
                onChange={setName}
                autoFocus
              />
            </div>

            <section className="mt-7">
              <h2 className="text-15 text-secondary">How often</h2>
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                {REPEAT_OPTIONS.map((option) => {
                  const isSelected = repeatType === option.id;
                  return (
                    <button
                      type="button"
                      key={option.id}
                      onClick={() => setRepeatType(option.id)}
                      aria-pressed={isSelected}
                      className={`min-h-12 rounded-card px-3 text-15 font-medium transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                        isSelected
                          ? "bg-accent text-bg"
                          : "border border-line bg-surface text-text hover:bg-hover"
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>

              {repeatType === "custom_days" && (
                <div className="mt-3 flex justify-between gap-2">
                  {DAYS_OF_WEEK.map(({ id, label, name: dayName }) => {
                    const isSelected = customDays.includes(id);
                    return (
                      <button
                        type="button"
                        key={id}
                        onClick={() => handleToggleDay(id)}
                        aria-label={`Toggle ${dayName}`}
                        aria-pressed={isSelected}
                        className={`flex aspect-square flex-1 items-center justify-center rounded-full text-13 font-medium transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                          isSelected
                            ? "bg-accent text-bg"
                            : "border border-line bg-surface text-secondary hover:bg-hover"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="mt-7">
              <h2 className="text-15 text-secondary">How hard is it for you</h2>
              <div className="mt-3 grid grid-cols-4 gap-2">
                {DIFFICULTY_OPTIONS.map((level) => {
                  const isSelected = difficulty === level;
                  return (
                    <button
                      type="button"
                      key={level}
                      onClick={() => setDifficulty(level)}
                      aria-pressed={isSelected}
                      className={`min-h-12 rounded-card px-1 text-15 font-medium transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                        isSelected
                          ? "bg-accent text-bg"
                          : "border border-line bg-surface text-text hover:bg-hover"
                      }`}
                    >
                      {level}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-14 text-secondary">
                Earns {getXpForDifficulty(difficulty)} XP each time.
              </p>
            </section>

            <section className="mt-7">
              <FloatingField
                id="create-habit-why"
                label="Why this matters"
                placeholder="So I finish one book a month."
                value={notes}
                onChange={setNotes}
                multiline
                rows={3}
              />
            </section>

            <details className="mt-7 rounded-card border border-line bg-surface">
              <summary className="flex min-h-12 cursor-pointer list-none items-center px-4 text-15 font-medium text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                Icon and category
              </summary>
              <div className="px-4 pb-4">
                <p className="mb-3 text-13 text-secondary">
                  Optional. Pick an icon, category and colour for this habit.
                </p>
                <HabitIconPicker
                  selectedIcon={selectedIcon}
                  selectedColor={selectedColor}
                  selectedCategory={category}
                  onSelectIcon={setSelectedIcon}
                  onSelectColor={setSelectedColor}
                  onSelectCategory={setCategory}
                />
              </div>
            </details>
          </form>
        </div>
      </div>

      <div
        className="sticky bottom-0 z-20 shrink-0 border-t border-line bg-bg px-[22px] pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3"
        style={kbOffset > 0 ? { paddingBottom: `${kbOffset + 12}px` } : undefined}
      >
        <div className="mx-auto w-full max-w-[560px]">
          <SaveButton
            type="submit"
            form="create-habit-form"
            state={saveState}
            fullWidth
            onClick={handleSave}
            disabled={isSubmitting}
            savingLabel="Saving habit..."
            doneLabel="Habit added"
            className="h-14 rounded-full text-17 font-heavy"
          >
            Start this habit
          </SaveButton>
        </div>
      </div>
    </div>
  );

  if (!mounted) return null;
  return createPortal(content, document.body);
}

export default CreateHabitModal;
