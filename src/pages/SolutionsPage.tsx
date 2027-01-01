import { ArrowRight, Check } from 'lucide-react';
import { SOLUTIONS_MODELS } from '../data/npAgencyData';
import { TOOL_ECOSYSTEM_GROUPS } from '../data/npAgencyData';
import { IndustriesSection } from '../components/IndustriesSection';
import { CtaBanner } from '../components/CtaBanner';

interface SolutionsPageProps {
  onApplyPlan: (services: string[], budgetLabel: string) => void;
  onNavigate: (path: string) => void;
}

export function SolutionsPage({ onApplyPlan, onNavigate }: SolutionsPageProps) {
  return (
    <>
      <section className="bg-white border-b border-[#E8EAED] py-16 lg:py-20">
        <div className="max-w-[1200px] mx-auto px-6">
          <div className="max-w-3xl">
            <p className="text-[13px] font-medium text-[#1A73E8] mb-3">
              Who We Help
            </p>
            <h1 className="font-display font-semibold text-[#202124] tracking-[-0.03em] leading-[1.08] text-[clamp(2.25rem,4vw,3.4rem)]">
              Structured around your business model and search priorities
            </h1>
            <p className="mt-5 text-[17px] leading-[1.65] text-[#5F6368] max-w-[62ch]">
              An e-commerce catalog, a growing service business, a local provider, and an
              established brand each face different search challenges. Choose the model aligned
              to your current goals.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
            {SOLUTIONS_MODELS.map((model) => (
              <article
                key={model.id}
                className="rounded-[28px] bg-[#F8F9FA] border border-[#DADCE0] p-7 sm:p-9 flex flex-col justify-between gap-7"
              >
                <div>
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="font-mono text-[13px] font-medium text-[#1A73E8] tabular-nums">
                      {model.tier}. {model.budgetRange}
                    </span>
                    <span className="text-[12px] text-[#5F6368]">{model.tagline}</span>
                  </div>

                  <h2 className="mt-3 font-display text-[26px] font-semibold tracking-[-0.02em] text-[#202124]">
                    {model.name}
                  </h2>
                  <p className="mt-3 text-[15px] leading-[1.65] text-[#5F6368]">{model.summary}</p>
                  <p className="mt-3 text-[13px] text-[#202124]">
                    <strong className="font-semibold">Ideal for: </strong>
                    <span className="text-[#5F6368]">{model.idealFor}</span>
                  </p>

                  <ul className="mt-6 pt-6 border-t border-[#DADCE0] space-y-2.5 text-[14px] text-[#3C4043]">
                    {model.deliverables.map((item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#1E8E3E] shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-5 border-t border-[#DADCE0] flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-[12px] text-[#70757A]">Primary focus</p>
                    <p className="text-[13px] font-medium text-[#202124]">{model.outcomeFocus}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onApplyPlan(model.defaultServices, model.budgetRange)}
                    className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-[#1A73E8] text-white text-[13px] font-medium hover:bg-[#1765CC] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Scope this program
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-[#F8F9FA] border-b border-[#E8EAED] py-16 lg:py-20">
        <div className="max-w-[1200px] mx-auto px-6">
          <div className="max-w-2xl mb-10">
            <p className="text-[13px] font-medium text-[#5F6368] mb-2">Tools we use</p>
            <h2 className="font-display text-[28px] font-semibold text-[#202124] tracking-[-0.02em]">
              Works with the platforms you already use
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {TOOL_ECOSYSTEM_GROUPS.map((group) => (
              <div
                key={group.group}
                className="rounded-[24px] bg-white border border-[#DADCE0] p-6 space-y-4"
              >
                <h3 className="font-display text-[16px] font-semibold text-[#202124]">
                  {group.group}
                </h3>
                <ul className="space-y-2 text-[14px] text-[#5F6368]">
                  {group.tools.map((tool) => (
                    <li key={tool}>{tool}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <IndustriesSection />

      <CtaBanner
        eyebrow="Not sure which fits?"
        title="Compare prices or try the free checks first"
        description="Look at our simple pricing tiers or test your own pages with the free tools before messaging us."
        primaryLabel="Open free tools"
        onPrimary={() => onNavigate('/tools')}
        secondaryLabel="See pricing"
        onSecondary={() => onNavigate('/pricing')}
      />
    </>
  );
}
