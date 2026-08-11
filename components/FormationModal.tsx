import React, { useEffect, useState } from 'react';
import { X, Check, AlertTriangle } from 'lucide-react';
import { Formation, FormationRole, FORMATIONS_BY_SIZE } from '../formations';

interface FormationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApply: (formation: Formation) => void;
  hasContent: boolean;
}

const SIZES = [3, 4, 5, 6, 7];

const ROLE_ORDER: FormationRole[] = ['DEF', 'MID', 'FWD'];

const describeFormation = (formation: Formation): string => {
  const counts: Record<FormationRole, number> = { GK: 0, DEF: 0, MID: 0, FWD: 0 };
  formation.slots.forEach((slot) => {
    counts[slot.role] += 1;
  });
  const parts = ['GK', ...ROLE_ORDER.filter((role) => counts[role] > 0).map((role) => `${counts[role]} ${role}`)];
  return parts.join(' · ');
};

export const FormationModal: React.FC<FormationModalProps> = ({ isOpen, onClose, onApply, hasContent }) => {
  const [selectedSize, setSelectedSize] = useState<number>(5);
  const [selectedFormationId, setSelectedFormationId] = useState<string | null>(
    FORMATIONS_BY_SIZE[5][0]?.id ?? null
  );
  const [confirmingFormation, setConfirmingFormation] = useState<Formation | null>(null);

  useEffect(() => {
    setSelectedFormationId(FORMATIONS_BY_SIZE[selectedSize]?.[0]?.id ?? null);
  }, [selectedSize]);

  useEffect(() => {
    if (!isOpen) setConfirmingFormation(null);
  }, [isOpen]);

  if (!isOpen) return null;

  const variants = FORMATIONS_BY_SIZE[selectedSize] ?? [];
  const selectedFormation = variants.find((f) => f.id === selectedFormationId) ?? null;

  const handleApply = () => {
    if (!selectedFormation) return;
    if (hasContent) {
      setConfirmingFormation(selectedFormation);
    } else {
      onApply(selectedFormation);
    }
  };

  const handleConfirmReplace = () => {
    if (confirmingFormation) onApply(confirmingFormation);
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm flex items-center justify-center p-2"
      onClick={onClose}
    >
      <div
        className="bg-surface border border-border rounded-lg shadow-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto flex flex-col sm:flex-row font-body"
        onClick={(e) => e.stopPropagation()}
      >
        {confirmingFormation ? (
          /* --- Replace-confirm sub-view (Design Decision 2 / Outside Voice Resolution 7) --- */
          <div className="flex-1 p-5 flex flex-col items-center text-center gap-3">
            <AlertTriangle size={28} className="text-home" />
            <h2 className="font-display font-bold text-lg text-text-primary">Replace current board?</h2>
            <p className="text-sm text-text-secondary max-w-xs">
              Applying "{confirmingFormation.name}" will clear the players and drawings currently on the pitch. This can be undone with Undo.
            </p>
            <div className="flex items-center gap-2 w-full mt-2">
              <button
                onClick={() => setConfirmingFormation(null)}
                className="min-h-11 flex-1 rounded-md border border-border text-text-secondary hover:text-text-primary hover:bg-text-secondary/10 transition-all font-medium"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmReplace}
                className="min-h-11 flex-1 rounded-md font-display font-semibold bg-home hover:brightness-110 text-white shadow-lg transition-all"
              >
                Replace Board
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Team size. A vertical rail beside the variants on tablet and up;
                a horizontal scrolling chip row above them on a narrow phone,
                where an 80px fixed rail eats a quarter of the width. */}
            <div className="shrink-0 flex flex-row sm:flex-col gap-2 p-3 border-b sm:border-b-0 sm:border-r border-border sm:w-20 overflow-x-auto no-scrollbar">
              <div className="hidden sm:block text-[11px] font-display font-semibold text-text-secondary uppercase tracking-widest text-center mb-1">
                Size
              </div>
              {SIZES.map((size) => (
                <button
                  key={size}
                  onClick={() => setSelectedSize(size)}
                  className={`min-w-11 min-h-11 shrink-0 px-3 sm:px-0 rounded-md font-display font-bold transition-all duration-200 ${
                    selectedSize === size
                      ? 'bg-accent-fill text-app-bg shadow-lg'
                      : 'text-text-secondary hover:text-text-primary hover:bg-text-secondary/10 bg-text-secondary/5'
                  }`}
                >
                  {size}v{size}
                </button>
              ))}
            </div>

            {/* Right column: variants + actions */}
            <div className="flex-1 overflow-y-auto p-3 flex flex-col min-w-0">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-text-primary font-display font-bold text-lg">Formations</h2>
                <button
                  onClick={onClose}
                  className="p-2 min-w-11 min-h-11 flex items-center justify-center rounded-md text-text-secondary hover:text-text-primary hover:bg-text-secondary/10 transition-all"
                  title="Close"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="flex flex-col gap-2 flex-1">
                {variants.map((formation) => (
                  <button
                    key={formation.id}
                    onClick={() => setSelectedFormationId(formation.id)}
                    className={`min-h-11 w-full text-left px-4 py-2.5 rounded-md border transition-all duration-200 flex items-center justify-between ${
                      selectedFormationId === formation.id
                        ? 'border-accent-fill bg-accent-fill/10'
                        : 'border-border bg-text-secondary/5 hover:bg-text-secondary/10'
                    }`}
                  >
                    <div>
                      <div className="text-text-primary font-semibold">{formation.name}</div>
                      <div className="text-text-secondary text-xs mt-0.5">{describeFormation(formation)}</div>
                    </div>
                    {selectedFormationId === formation.id && (
                      <Check size={18} className="text-accent-text shrink-0" />
                    )}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 mt-3 pt-3 border-t border-border">
                <button
                  onClick={onClose}
                  className="min-h-11 flex-1 rounded-md border border-border text-text-secondary hover:text-text-primary hover:bg-text-secondary/10 transition-all font-medium"
                >
                  Cancel
                </button>
                <button
                  onClick={handleApply}
                  disabled={!selectedFormation}
                  className={`min-h-11 flex-1 rounded-md font-display font-semibold transition-all ${
                    selectedFormation
                      ? 'bg-accent-fill hover:brightness-110 text-app-bg shadow-lg'
                      : 'bg-text-secondary/10 text-text-secondary/40 cursor-not-allowed'
                  }`}
                >
                  Apply Formation
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
