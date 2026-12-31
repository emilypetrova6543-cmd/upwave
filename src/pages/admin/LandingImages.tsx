import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { toast } from 'sonner';
import { Upload, Loader2, RotateCcw } from 'lucide-react';

import logoFallback from '@/assets/logo.png';
import dashboardsFallback from '@/assets/upwave-dashboards.png';
import pillarsFallback from '@/assets/pillars.png';
import brandTrioFallback from '@/assets/brand-trio.png';

type Slot = 'logo' | 'hero' | 'pillars' | 'brand_trio';

const SLOTS: { key: Slot; label: string; description: string; fallback: string }[] = [
  { key: 'logo', label: 'Logo', description: 'Shown in the top navigation and footer.', fallback: logoFallback },
  { key: 'hero', label: 'Hero Dashboards', description: 'Large image in the hero section.', fallback: dashboardsFallback },
  { key: 'pillars', label: 'Pillars', description: '"Bring Science to Top-of-Funnel" image.', fallback: pillarsFallback },
  { key: 'brand_trio', label: 'Brand Trio', description: 'Brand Lift / Optimization / Reach diagram.', fallback: brandTrioFallback },
];

export default function LandingImages() {
  const [urls, setUrls] = useState<Record<Slot, string | null>>({
    logo: null, hero: null, pillars: null, brand_trio: null,
  });
  const [uploading, setUploading] = useState<Slot | null>(null);
  const fileRefs = useRef<Record<Slot, HTMLInputElement | null>>({
    logo: null, hero: null, pillars: null, brand_trio: null,
  });

  const load = async () => {
    const { data, error } = await supabase.from('landing_images').select('slot, image_url');
    if (error) { toast.error('Failed to load images'); return; }
    const next = { logo: null, hero: null, pillars: null, brand_trio: null } as Record<Slot, string | null>;
    data?.forEach((r: any) => { next[r.slot as Slot] = r.image_url; });
    setUrls(next);
  };

  useEffect(() => { load(); }, []);

  const handleUpload = async (slot: Slot, file: File) => {
    if (!file.type.startsWith('image/')) { toast.error('Please select an image'); return; }
    if (file.size > 8 * 1024 * 1024) { toast.error('Image must be under 8MB'); return; }
    setUploading(slot);
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
      const path = `landing/${slot}-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from('platform-assets')
        .upload(path, file, { cacheControl: '3600', upsert: true, contentType: file.type });
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from('platform-assets').getPublicUrl(path);
      const publicUrl = pub.publicUrl;

      const { error: dbErr } = await supabase
        .from('landing_images')
        .upsert({ slot, image_url: publicUrl, updated_at: new Date().toISOString() }, { onConflict: 'slot' });
      if (dbErr) throw dbErr;

      setUrls((u) => ({ ...u, [slot]: publicUrl }));
      toast.success('Image updated');
    } catch (e: any) {
      toast.error(e?.message || 'Upload failed');
    } finally {
      setUploading(null);
    }
  };

  const handleReset = async (slot: Slot) => {
    setUploading(slot);
    try {
      const { error } = await supabase
        .from('landing_images')
        .upsert({ slot, image_url: null, updated_at: new Date().toISOString() }, { onConflict: 'slot' });
      if (error) throw error;
      setUrls((u) => ({ ...u, [slot]: null }));
      toast.success('Reset to default');
    } catch (e: any) {
      toast.error(e?.message || 'Reset failed');
    } finally {
      setUploading(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Landing Page Images</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Replace the photos shown on the public landing page. Changes appear immediately.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {SLOTS.map(({ key, label, description, fallback }) => {
          const current = urls[key] || fallback;
          const isCustom = !!urls[key];
          const isBusy = uploading === key;
          return (
            <Card key={key} className="p-4 flex flex-col gap-3">
              <div>
                <h3 className="font-semibold">{label}</h3>
                <p className="text-xs text-muted-foreground">{description}</p>
              </div>
              <div className="bg-muted/40 border rounded-md flex items-center justify-center p-3 min-h-[160px]">
                <img src={current} alt={label} className="max-h-48 max-w-full object-contain" />
              </div>
              <input
                ref={(el) => { fileRefs.current[key] = el; }}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUpload(key, f);
                  e.target.value = '';
                }}
              />
              <div className="flex gap-2 flex-wrap">
                <Button
                  size="sm"
                  onClick={() => fileRefs.current[key]?.click()}
                  disabled={isBusy}
                >
                  {isBusy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Upload className="h-4 w-4 mr-2" />}
                  {isCustom ? 'Replace' : 'Upload'}
                </Button>
                {isCustom && (
                  <Button size="sm" variant="outline" onClick={() => handleReset(key)} disabled={isBusy}>
                    <RotateCcw className="h-4 w-4 mr-2" />
                    Reset to default
                  </Button>
                )}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
