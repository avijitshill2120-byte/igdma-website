import { LEADERSHIP_TEAM, OFFICES, OPERATING_PRINCIPLES, SITE_IMAGES } from '../data/sitePlanData';
import { ImageWithFallback } from '../components/ImageWithFallback';
import { CtaBanner } from '../components/CtaBanner';

interface AboutPageProps {
  onNavigate: (path: string) => void;
}

export function AboutPage({ onNavigate }: AboutPageProps) {
  return (
    <>
      <section className="bg-white border-b border-[#E8EAED] py-16 lg:py-20">
        <div className="max-w-[1200px] mx-auto px-6">
          <div className="max-w-3xl">
            <p className="text-[13px] font-medium text-[#1A73E8] mb-3">
              About IGDMA
            </p>
            <h1 className="font-display font-semibold text-[#202124] tracking-[-0.03em] leading-[1.08] text-[clamp(2.25rem,4vw,3.4rem)]">
              An SEO-focused agency built on clear strategy and honest execution.
            </h1>
            <p className="mt-5 text-[17px] leading-[1.65] text-[#5F6368] max-w-[64ch]">
              IGDMA – International Growth &amp; Digital Marketing Agency – helps businesses
              strengthen online visibility through search engine optimization, organic content
              strategy, and AI Search Optimization. Founded by <strong>Avijit Shill</strong> and{' '}
              <strong>Hridoy Hossain</strong> after collaborating on client digital projects for
              more than two years, our work centers on clarity, realistic expectations, and
              structured execution.
            </p>
          </div>

          <div className="mt-12 rounded-[28px] overflow-hidden border border-[#E8EAED] aspect-[16/9] max-h-[500px]">
            <ImageWithFallback
              src={SITE_IMAGES.aboutTeam}
              alt="IGDMA team reviewing client website and SEO work"
              className="w-full h-full"
              label="IGDMA Team"
            />
          </div>
        </div>
      </section>

      <section className="bg-[#F8F9FA] border-b border-[#E8EAED] py-16 lg:py-20">
        <div className="max-w-[1200px] mx-auto px-6">
          <h2 className="font-display text-[28px] font-semibold text-[#202124] tracking-[-0.02em] mb-10">
            Working methodology
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {OPERATING_PRINCIPLES.map((item) => (
              <div key={item.index} className="pt-6 border-t border-[#DADCE0]">
                <span className="font-mono text-[13px] font-medium text-[#1A73E8] tabular-nums">
                  {item.index}.
                </span>
                <h3 className="mt-2 font-display text-[20px] font-semibold text-[#202124]">
                  {item.title}
                </h3>
                <p className="mt-2.5 text-[15px] leading-[1.65] text-[#5F6368]">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-white border-b border-[#E8EAED] py-16 lg:py-20">
        <div className="max-w-[1200px] mx-auto px-6">
          <div className="max-w-2xl mb-10">
            <p className="text-[13px] font-medium text-[#5F6368] mb-2">Founders &amp; team</p>
            <h2 className="font-display text-[28px] font-semibold text-[#202124] tracking-[-0.02em]">
              Direct oversight from the founders and specialists on your account
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {LEADERSHIP_TEAM.map((person) => (
              <div
                key={person.name}
                className="rounded-[24px] bg-[#F8F9FA] border border-[#DADCE0] p-7 flex flex-col justify-between gap-4"
              >
                <div>
                  <p className="text-[12px] text-[#5F6368]">
                    {person.role} · {person.location}
                  </p>
                  <h3 className="mt-1.5 font-display text-[21px] font-semibold text-[#202124]">
                    {person.name}
                  </h3>
                  <p className="mt-3 text-[14px] leading-[1.6] text-[#5F6368]">{person.bio}</p>
                </div>
                <p className="text-[12px] font-medium text-[#1A73E8] pt-4 border-t border-[#DADCE0]">
                  {person.focus}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-16 pt-12 border-t border-[#E8EAED]">
            <h2 className="font-display text-[22px] font-semibold text-[#202124] mb-6">
              Office and contact
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {OFFICES.map((office) => (
                <div key={office.city} className="space-y-1.5 text-[14px]">
                  <h3 className="font-display text-[17px] font-semibold text-[#202124]">
                    {office.city}
                  </h3>
                  <p className="text-[12px] font-medium text-[#1A73E8]">{office.region}</p>
                  <p className="text-[#5F6368]">{office.address}</p>
                  <p className="text-[#70757A] text-[13px] tabular-nums">
                    {office.hours} · {office.timezone}
                  </p>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-14 pt-12 border-t border-[#E8EAED] grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-2xl bg-[#F8F9FA] border border-[#DADCE0] p-6 space-y-2">
              <h3 className="font-display text-[17px] font-semibold text-[#202124]">
                Where is IGDMA based?
              </h3>
              <p className="text-[14.5px] leading-[1.6] text-[#5F6368]">
                Our office is at 174/1 North Chayabithi, Gazipur 1700, Bangladesh. We work with
                local businesses and remote clients across different time zones.
              </p>
            </div>
            <div className="rounded-2xl bg-[#F8F9FA] border border-[#DADCE0] p-6 space-y-2">
              <h3 className="font-display text-[17px] font-semibold text-[#202124]">
                Who manages my project?
              </h3>
              <p className="text-[14.5px] leading-[1.6] text-[#5F6368]">
                Avijit Shill and Hridoy Hossain oversee client work directly, alongside our SEO,
                content, ad, and web specialists.
              </p>
            </div>
          </div>
        </div>
      </section>

      <CtaBanner
        eyebrow="Next Step"
        title="Discuss your website and SEO priorities"
        description="Share your domain and business goals. We review every inquiry carefully and respond with clear next steps."
        primaryLabel="Request a Consultation"
        onPrimary={() => onNavigate('/contact')}
        secondaryLabel="Explore Pricing"
        onSecondary={() => onNavigate('/pricing')}
      />
    </>
  );
}
