import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { toast } from 'sonner';
import { Upload, Loader2, RotateCcw, User } from 'lucide-react';

export const LEADERSHIP_MEMBERS: { key: string; name: string; role: string }[] = [
  { key: 'chris-kelly', name: 'Chris Kelly', role: 'CEO — Chief Executive Officer' },
  { key: 'ajey-bhir', name: 'Ajey Bhir', role: 'CFO — Chief Financial Officer' },
  { key: 'jess-armstrong', name: 'Jess Armstrong', role: 'EVP, Marketing' },
  { key: 'george-london', name: 'George London', role: 'CTO — Chief Technology Officer' },
  { key: 'jon-stewart', name: 'Jon Stewart', role: 'EVP, Customer Success and Analytics' },
  { key: 'kendra-ingram', name: 'Kendra Ingram', role: 'SVP, People Operations and Talent Acquisition' },
  { key: 'jeremy-obrien', name: "Jeremy O'Brien", role: 'VP, Product Management' },
];

export default function LeadershipPhotos() {
  const [urls, setUrls] = useState<Record<string, string | null>>({});
  const [uploading, setUploading] = useState<string | null>(null);
  const fileRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const load = async () => {
    const { data, error } = await supabase.from('leadership_photos').select('member_key, photo_url');
    if (error) { toast.error('Failed to load photos'); return; }
    const next: Record<string, string | null> = {};
    data?.forEach((r: any) => { next[r.member_key] = r.photo_url; });
    setUrls(next);
  };

  useEffect(() => { load(); }, []);

  const handleUpload = async (key: string, file: File) => {
    if (!file.type.startsWith('image/')) { toast.error('Please select an image'); return; }
    if (file.size > 8 * 1024 * 1024) { toast.error('Image must be under 8MB'); return; }
    setUploading(key);
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
      const path = `leadership/${key}-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from('platform-assets')
        .upload(path, file, { cacheControl: '3600', upsert: true, contentType: file.type });
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from('platform-assets').getPublicUrl(path);
      const publicUrl = pub.publicUrl;

      const { error: dbErr } = await supabase
        .from('leadership_photos')
        .upsert({ member_key: key, photo_url: publicUrl, updated_at: new Date().toISOString() }, { onConflict: 'member_key' });
      if (dbErr) throw dbErr;

      setUrls((u) => ({ ...u, [key]: publicUrl }));
      toast.success('Photo updated');
    } catch (e: any) {
      toast.error(e?.message || 'Upload failed');
    } finally {
      setUploading(null);
    }
  };

  const handleReset = async (key: string) => {
    setUploading(key);
    try {
      const { error } = await supabase
        .from('leadership_photos')
        .upsert({ member_key: key, photo_url: null, updated_at: new Date().toISOString() }, { onConflict: 'member_key' });
      if (error) throw error;
      setUrls((u) => ({ ...u, [key]: null }));
      toast.success('Photo removed');
    } catch (e: any) {
      toast.error(e?.message || 'Reset failed');
    } finally {
      setUploading(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Leadership Photos</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Upload a photo for each leadership team member. Photos appear on the About → Team page.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {LEADERSHIP_MEMBERS.map(({ key, name, role }) => {
          const current = urls[key];
          const isBusy = uploading === key;
          return (
            <Card key={key} className="p-4 flex flex-col gap-3">
              <div>
                <h3 className="font-semibold leading-tight">{name}</h3>
                <p className="text-xs text-primary">{role}</p>
              </div>
              <div className="bg-muted/40 border rounded-md flex items-center justify-center min-h-[180px] overflow-hidden">
                {current ? (
                  <img src={current} alt={name} className="w-full h-48 object-cover" />
                ) : (
                  <div className="flex flex-col items-center text-muted-foreground text-xs gap-2 p-4">
                    <User className="h-10 w-10" />
                    <span>No photo uploaded</span>
                  </div>
                )}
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
                <Button size="sm" onClick={() => fileRefs.current[key]?.click()} disabled={isBusy}>
                  {isBusy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Upload className="h-4 w-4 mr-2" />}
                  {current ? 'Replace' : 'Upload'}
                </Button>
                {current && (
                  <Button size="sm" variant="outline" onClick={() => handleReset(key)} disabled={isBusy}>
                    <RotateCcw className="h-4 w-4 mr-2" />
                    Remove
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
