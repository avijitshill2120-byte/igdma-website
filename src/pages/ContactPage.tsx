import { useEffect } from 'react';
import { OFFICES, SITE_IMAGES } from '../data/sitePlanData';
import { useCms } from '../lib/cmsStore';
import { ContactRouteAction } from '../lib/router';
import { ImageWithFallback } from '../components/ImageWithFallback';
import { AuditSection } from '../components/AuditSection';

interface ContactPageProps {
  action?: ContactRouteAction;
  selectedServices: string[];
  onToggleService: (serviceTitle: string) => void;
  selectedBudget: string;
  onBudgetChange: (budget: string) => void;
}

export function ContactPage({
  action = 'default',
  selectedServices,
  onToggleService,
  selectedBudget,
  onBudgetChange,
}: ContactPageProps) {
  const { settings } = useCms();

  useEffect(() => {
    if (action === 'audit') {
      const timer = window.setTimeout(() => {
        document.getElementById('audit')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
      return () => window.clearTimeout(timer);
    }
  }, [action]);

  const headerCopy =
    action === 'audit'
      ? {
          eyebrow: 'Free Website & Search Audit',
          heading: 'Request a practical review of your site',
          body: 'Share your domain and priority goals below. We review technical health, search intent alignment, and AI search readiness, then reply with clear next steps.',
        }
      : action === 'consultation'
        ? {
            eyebrow: 'Book a Strategy Consultation',
            heading: 'Plan your next SEO and digital growth phase',
            body: 'Tell us about your market, current traffic channels, and timeline. We will prepare focused questions and recommendations before our call.',
          }
        : {
            eyebrow: 'Contact IGDMA',
            heading: 'Start a conversation about your website',
            body: 'Share your domain, target market, and the challenges you want to address. We review every inquiry carefully and follow up with clear next steps.',
          };

  const contactChannels = [
    {
      label: 'Email us',
      value: settings.email,
      href: `mailto:${settings.email}`,
      note: 'Direct replies from our strategy team',
    },
    {
      label: 'Phone',
      value: settings.phone,
      href: `tel:${settings.phone.replace(/[^\d+]/g, '')}`,
      note: 'Direct line · Gazipur, Bangladesh',
    },
    {
      label: 'WhatsApp',
      value: settings.whatsappDisplay,
      href: settings.whatsappUrl,
      note: 'Fastest way to start a conversation',
      external: true,
    },
  ];

  return (
    <>
      <section className="bg-white border-b border-[#E8EAED] pt-16 pb-12">
        <div className="max-w-[1200px] mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-[13px] font-medium text-[#1A73E8] mb-3">
              {headerCopy.eyebrow}
            </p>
            <h1 className="font-display font-semibold text-[#202124] tracking-[-0.03em] leading-[1.08] text-[clamp(2.25rem,4vw,3.4rem)]">
              {headerCopy.heading}
            </h1>
            <p className="mt-5 text-[16px] leading-[1.65] text-[#5F6368] max-w-[56ch]">
              {headerCopy.body}
            </p>

            <div className="mt-7 grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6 border-t border-[#E8EAED]">
              {contactChannels.map((channel) => (
                <div key={channel.label} className="space-y-0.5 text-[13px]">
                  <div className="text-[#5F6368]">{channel.label}</div>
                  <a
                    href={channel.href}
                    target={channel.external ? '_blank' : undefined}
                    rel={channel.external ? 'noreferrer' : undefined}
                    className="block font-medium text-[#1A73E8] hover:underline tabular-nums break-words"
                  >
                    {channel.value}
                  </a>
                  <div className="text-[12px] text-[#70757A]">{channel.note}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="lg:col-span-6">
            <div className="rounded-[28px] overflow-hidden border border-[#E8EAED] aspect-[16/9]">
              <ImageWithFallback
                src={SITE_IMAGES.contactLounge}
                alt="Sunlit IGDMA consultation and strategy meeting lounge"
                className="w-full h-full"
                label="IGDMA Consultation Lounge"
              />
            </div>
          </div>
        </div>
      </section>

      <AuditSection
        selectedServices={selectedServices}
        onToggleService={onToggleService}
        selectedBudget={selectedBudget}
        onBudgetChange={onBudgetChange}
      />

      <section className="bg-[#F8F9FA] py-16">
        <div className="max-w-[1200px] mx-auto px-6 grid grid-cols-1 md:grid-cols-3 gap-8">
          {OFFICES.map((office, idx) => (
            <div key={office.city} className="space-y-1.5 text-[14px]">
              <h2 className="font-display text-[17px] font-semibold text-[#202124]">
                {office.city} · <span className="font-normal text-[#5F6368]">{office.region}</span>
              </h2>
              <p className="text-[#5F6368]">
                {idx === 0
                  ? settings.address
                  : idx === 1
                    ? `Phone & WhatsApp: ${settings.phone}`
                    : office.address}
              </p>
              <p className="text-[#70757A] text-[13px] tabular-nums">
                {idx === 0 ? settings.officeHours : idx === 1 ? `Email: ${settings.email}` : office.hours}
              </p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
