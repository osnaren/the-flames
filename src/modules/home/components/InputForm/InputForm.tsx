import { useDeferredAction } from '@/hooks/useDeferredAction';
import { useGameIntegration } from '@/hooks/useGameIntegration';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { validateFlamesInput, validateName } from '@/utils/validation';
import { motion } from 'framer-motion';
import { Heart } from 'lucide-react';
import { memo, useCallback, useMemo, useState } from 'react';
import type { GameStage } from '../../types';

interface InputFormProps {
  initialName1: string;
  initialName2: string;
  onSubmit: (firstName: string, secondName: string) => void;
  shouldAnimate: boolean;
  stage: GameStage;
  isCollapsing?: boolean;
  isProcessing?: boolean;
}

interface FormErrors {
  name1?: string[];
  name2?: string[];
  general?: string[];
}

function InputFormComponent({
  initialName1,
  initialName2,
  onSubmit,
  shouldAnimate,
  isProcessing = false,
}: InputFormProps) {
  // Draft changes stay local while the surrounding game and layout are mounted.
  const [name1, setName1] = useState(initialName1);
  const [name2, setName2] = useState(initialName2);
  const [errors, setErrors] = useState<FormErrors>({});
  const [focusedField, setFocusedField] = useState<'name1' | 'name2' | null>(null);
  const { formSubmit, sound } = useGameIntegration();
  const hydrated = usePreferencesStore((state) => state.hydrated);
  const [isSubmitting, startSubmitTransition] = useDeferredAction();
  const isBusy = isProcessing || isSubmitting;
  const compactDevice = useMediaQuery('(max-width: 767px), (pointer: coarse)');
  const animateDecorations = shouldAnimate && !compactDevice;
  const SubmitButton = compactDevice ? 'button' : motion.button;

  // Individual field validation
  const validateField = useCallback((fieldName: 'name1' | 'name2', value: string) => {
    if (!value.trim()) {
      setErrors((prev) => ({ ...prev, [fieldName]: undefined }));
      return;
    }

    const result = validateName(value);
    if (!result.isValid) {
      setErrors((prev) => ({ ...prev, [fieldName]: result.errors }));
    } else {
      setErrors((prev) => ({ ...prev, [fieldName]: undefined }));
    }
  }, []);

  // Cross-field validation
  const validateCrossFields = useCallback(() => {
    if (!name1.trim() || !name2.trim()) {
      setErrors((prev) => ({ ...prev, general: undefined }));
      return;
    }

    const result = validateFlamesInput(name1, name2);
    if (result.errors.general?.length) {
      setErrors((prev) => ({ ...prev, general: result.errors.general }));
    } else {
      setErrors((prev) => ({ ...prev, general: undefined }));
    }
  }, [name1, name2]);

  // Input handlers
  const handleName1Change = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setName1(e.target.value);
    setErrors((prev) => ({ ...prev, name1: undefined, general: undefined }));
  }, []);

  const handleName2Change = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setName2(e.target.value);
    setErrors((prev) => ({ ...prev, name2: undefined, general: undefined }));
  }, []);

  const handleBlur = useCallback(
    (field: 'name1' | 'name2') => {
      setFocusedField(null);
      const value = field === 'name1' ? name1 : name2;
      validateField(field, value);
      if (name1.trim() && name2.trim()) {
        setTimeout(() => validateCrossFields(), 50);
      }
    },
    [name1, name2, validateField, validateCrossFields]
  );

  // Form validation state
  const isFormValid = useMemo(() => {
    const hasErrors = Boolean(errors.name1?.length || errors.name2?.length || errors.general?.length);
    return name1.trim() && name2.trim() && !hasErrors;
  }, [name1, name2, errors]);

  // Form submission
  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (isBusy) return;

      const name1Result = validateName(name1);
      const name2Result = validateName(name2);
      const combinedResult = validateFlamesInput(name1, name2);

      const validationErrors: FormErrors = {
        name1: name1Result.isValid ? undefined : name1Result.errors,
        name2: name2Result.isValid ? undefined : name2Result.errors,
        general: combinedResult.errors.general,
      };

      setErrors(validationErrors);

      if (name1Result.isValid && name2Result.isValid && combinedResult.isValid) {
        startSubmitTransition(() => {
          void formSubmit();
          onSubmit(name1, name2);
        });
      }
    },
    [onSubmit, isBusy, name1, name2, formSubmit, startSubmitTransition]
  );

  return (
    <motion.div
      className="relative mx-auto w-full max-w-lg"
      initial={false}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={
        shouldAnimate
          ? {
              opacity: 0,
              scale: 0.9,
              y: -20,
              transition: { duration: 0.35, ease: 'easeInOut' },
            }
          : undefined
      }
      transition={{
        duration: 0.6,
        ease: [0.25, 0.46, 0.45, 0.94],
      }}
    >
      {/* Glass Card */}
      <motion.div
        className={`relative overflow-hidden rounded-3xl border border-white/20 p-6 md:p-8 dark:border-white/10 ${compactDevice ? 'bg-white shadow-lg dark:bg-[#211b1a]' : 'bg-white/80 shadow-2xl backdrop-blur-xl dark:bg-black/40'}`}
        whileHover={
          animateDecorations && !isBusy
            ? {
                boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25), 0 0 0 1px rgba(255,255,255,0.1)',
              }
            : {}
        }
      >
        {/* Decorative colour blobs: soft radial gradients instead of blur filters */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -top-24 -right-24 h-56 w-56 rounded-full ${shouldAnimate ? 'motion-drift' : ''}`}
          style={
            {
              backgroundImage:
                'radial-gradient(circle, rgb(236 72 153 / 0.22), rgb(168 85 247 / 0.08) 45%, transparent 70%)',
              '--drift-duration': '14s',
            } as React.CSSProperties
          }
        />
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -bottom-24 -left-24 h-56 w-56 rounded-full ${shouldAnimate ? 'motion-drift' : ''}`}
          style={
            {
              backgroundImage:
                'radial-gradient(circle, rgb(59 130 246 / 0.2), rgb(6 182 212 / 0.08) 45%, transparent 70%)',
              '--drift-duration': '17s',
              '--drift-delay': '-6s',
            } as React.CSSProperties
          }
        />

        <form onSubmit={handleSubmit} className="relative space-y-6">
          {/* Header */}
          <div className="mb-6 text-center">
            <div className="relative mx-auto mb-3 h-12 w-12">
              {shouldAnimate && (
                <span
                  aria-hidden="true"
                  className="motion-ring absolute inset-0 rounded-full border-2 border-pink-400/60"
                />
              )}
              <div
                className={`relative flex h-12 w-12 items-center justify-center rounded-full bg-linear-to-br from-pink-500 to-rose-500 shadow-lg shadow-pink-500/30 ${shouldAnimate ? 'motion-pulse' : ''}`}
                style={{ '--pulse-scale': '1.08', '--pulse-duration': '2.6s' } as React.CSSProperties}
              >
                <Heart className="h-6 w-6 text-white" fill="currentColor" />
              </div>
            </div>
            <h2 className="font-heading text-on-surface text-xl font-bold md:text-2xl">Enter Two Names</h2>
            <p className="text-on-surface-variant mt-1 text-sm">Find out what destiny has in store</p>
          </div>

          {/* Input Fields */}
          <div className="space-y-4">
            {/* Name 1 */}
            <div className="group">
              <label htmlFor="name1" className="text-on-surface mb-2 block text-sm font-semibold">
                First Name
              </label>
              <div className="relative">
                <input
                  id="name1"
                  type="text"
                  value={name1}
                  onChange={handleName1Change}
                  onFocus={() => {
                    sound.playSound('pop');
                    if (animateDecorations) setFocusedField('name1');
                  }}
                  onBlur={() => handleBlur('name1')}
                  aria-describedby={errors.name1?.length ? 'name1-error' : undefined}
                  aria-invalid={errors.name1?.length ? 'true' : undefined}
                  className={`w-full rounded-xl border-2 bg-white/50 px-4 py-3.5 text-base font-medium transition-all duration-200 placeholder:text-gray-400 focus:outline-none dark:bg-white/5 ${
                    errors.name1?.length
                      ? 'border-red-400 focus:border-red-500 focus:ring-4 focus:ring-red-500/20'
                      : 'focus:border-primary focus:ring-primary/20 dark:focus:border-primary border-gray-200 hover:border-gray-300 focus:ring-4 dark:border-gray-700'
                  }`}
                  placeholder="Your name..."
                  required
                  disabled={!hydrated || isBusy}
                  autoComplete="off"
                  suppressHydrationWarning
                />
                {/* Focus glow effect */}
                {focusedField === 'name1' && animateDecorations && (
                  <motion.div
                    className="absolute inset-0 -z-10 rounded-xl bg-linear-to-r from-pink-500/20 to-purple-500/20 blur-md"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                  />
                )}
              </div>
              {errors.name1?.[0] && (
                <motion.p
                  id="name1-error"
                  role="alert"
                  className="mt-1.5 text-sm text-red-500"
                  initial={{ opacity: 0, y: -5 }}
                  animate={{ opacity: 1, y: 0 }}
                >
                  {errors.name1[0]}
                </motion.p>
              )}
            </div>

            {/* Heart divider */}
            <div className="flex items-center justify-center py-1">
              <div className="h-px flex-1 bg-linear-to-r from-transparent via-gray-300 to-transparent dark:via-gray-600" />
              <span
                aria-hidden="true"
                className={`mx-4 inline-block text-2xl transition-transform duration-300 ${shouldAnimate && name1 && name2 ? 'motion-pulse' : ''}`}
                style={{ '--pulse-scale': '1.22', '--pulse-duration': '1s' } as React.CSSProperties}
              >
                💕
              </span>
              <div className="h-px flex-1 bg-linear-to-r from-transparent via-gray-300 to-transparent dark:via-gray-600" />
            </div>

            {/* Name 2 */}
            <div className="group">
              <label htmlFor="name2" className="text-on-surface mb-2 block text-sm font-semibold">
                Second Name
              </label>
              <div className="relative">
                <input
                  id="name2"
                  type="text"
                  value={name2}
                  onChange={handleName2Change}
                  onFocus={() => {
                    sound.playSound('pop');
                    if (animateDecorations) setFocusedField('name2');
                  }}
                  onBlur={() => handleBlur('name2')}
                  aria-describedby={errors.name2?.length ? 'name2-error' : undefined}
                  aria-invalid={errors.name2?.length ? 'true' : undefined}
                  className={`w-full rounded-xl border-2 bg-white/50 px-4 py-3.5 text-base font-medium transition-all duration-200 placeholder:text-gray-400 focus:outline-none dark:bg-white/5 ${
                    errors.name2?.length
                      ? 'border-red-400 focus:border-red-500 focus:ring-4 focus:ring-red-500/20'
                      : 'focus:border-primary focus:ring-primary/20 dark:focus:border-primary border-gray-200 hover:border-gray-300 focus:ring-4 dark:border-gray-700'
                  }`}
                  placeholder="Their name..."
                  required
                  disabled={!hydrated || isBusy}
                  autoComplete="off"
                  suppressHydrationWarning
                />
                {focusedField === 'name2' && animateDecorations && (
                  <motion.div
                    className="absolute inset-0 -z-10 rounded-xl bg-linear-to-r from-blue-500/20 to-cyan-500/20 blur-md"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                  />
                )}
              </div>
              {errors.name2?.[0] && (
                <motion.p
                  id="name2-error"
                  role="alert"
                  className="mt-1.5 text-sm text-red-500"
                  initial={{ opacity: 0, y: -5 }}
                  animate={{ opacity: 1, y: 0 }}
                >
                  {errors.name2[0]}
                </motion.p>
              )}
            </div>

            {/* General Errors */}
            {errors.general?.[0] && (
              <motion.div
                role="alert"
                aria-live="polite"
                className="rounded-xl bg-red-50 p-3 text-center text-sm text-red-600 dark:bg-red-900/20 dark:text-red-400"
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
              >
                {errors.general[0]}
              </motion.div>
            )}
          </div>

          {/* Submit Button */}
          <SubmitButton
            type="submit"
            disabled={!hydrated || !isFormValid || isBusy}
            className="group relative w-full overflow-hidden rounded-xl bg-linear-to-r from-pink-500 via-rose-500 to-red-500 px-6 py-4 font-bold text-white shadow-lg shadow-rose-500/25 transition-[box-shadow,opacity,transform] duration-300 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            {...(!compactDevice && {
              whileHover:
                animateDecorations && isFormValid && !isBusy
                  ? { scale: 1.02, boxShadow: '0 20px 40px -10px rgba(236, 72, 153, 0.5)' }
                  : {},
              whileTap: animateDecorations && isFormValid && !isBusy ? { scale: 0.98 } : {},
            })}
          >
            {/* Shine effect */}
            <span
              aria-hidden="true"
              className={`absolute inset-0 bg-linear-to-r from-transparent via-white/30 to-transparent ${shouldAnimate && isFormValid && !isBusy ? 'motion-sweep' : 'opacity-0'}`}
            />

            <span className="relative flex items-center justify-center gap-2">
              {isBusy ? (
                <>
                  <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white motion-reduce:animate-none" />
                  <span>Finding destiny...</span>
                </>
              ) : (
                <>
                  <span className="text-lg">🔥</span>
                  <span>Reveal Your FLAMES</span>
                  <span className="text-lg">🔥</span>
                </>
              )}
            </span>
          </SubmitButton>
        </form>
      </motion.div>
    </motion.div>
  );
}

export const InputForm = memo(InputFormComponent);

export default InputForm;
