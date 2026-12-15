"use client";

import React, { useState, useRef, useTransition, useMemo, useEffect } from "react";
import { ProfileRecord, updateProfile, uploadAvatarFile, uploadBusinessAsset } from "@/features/profile/actions/profile";
import { SignaturePad } from "@/features/documents/components/documents/SignaturePad";
import { AVATAR_PRESETS } from "@/lib/avatar-presets";
import { QualityIconRenderer } from "@/lib/lucide-icons";
import { AvatarDisplay } from "@/components/AvatarDisplay";
import { optimizeImageToWebP, OptimizedImageResult } from "@/features/profile/lib/image-optimizer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  Building2,
  UserCheck,
  FileText,
  Landmark,
  ImagePlus,
  User,
  Upload,
  SquareUser,
  Check,
  Save,
  ExternalLink,
  Loader2,
  Share2,
  ChevronRight,
  Eye,
  PenTool,
  Receipt,
} from "lucide-react";
import Swal from "@/lib/swal";
import { useRouter } from "next/navigation";

interface ProfileFormClientProps {
  initialProfile: ProfileRecord | null;
}

type ProfileCategory = "profile" | "social" | "business";

export function ProfileFormClient({ initialProfile }: ProfileFormClientProps) {
  const [activeCategory, setActiveCategory] = useState<ProfileCategory>("profile");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const tab = new URLSearchParams(window.location.search).get("tab");
    if (tab === "profile" || tab === "social" || tab === "business") {
      setActiveCategory(tab);
    }
  }, []);

  const handleCategoryChange = (cat: ProfileCategory) => {
    setActiveCategory(cat);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", cat);
      window.history.replaceState(null, "", url.toString());
    }
  };
  const [displayName, setDisplayName] = useState(
    initialProfile?.display_name || initialProfile?.username || ""
  );
  const [avatarType, setAvatarType] = useState<"icon" | "upload">(
    (initialProfile?.avatar_type as "icon" | "upload") || "icon"
  );
  const [avatarIcon, setAvatarIcon] = useState(
    initialProfile?.avatar_icon || "User"
  );
  const [avatarUrl, setAvatarUrl] = useState(initialProfile?.avatar_url || "");

  // Social Links
  const [instagramUrl, setInstagramUrl] = useState(
    initialProfile?.instagram_url || ""
  );
  const [facebookUrl, setFacebookUrl] = useState(
    initialProfile?.facebook_url || ""
  );
  const [youtubeUrl, setYoutubeUrl] = useState(
    initialProfile?.youtube_url || ""
  );
  const [tiktokUrl, setTiktokUrl] = useState(
    initialProfile?.tiktok_url || ""
  );

  // Business / Document Settings
  const [entityType, setEntityType] = useState<"individual" | "company">(
    initialProfile?.entity_type === "company" ? "company" : "individual"
  );
  const [businessName, setBusinessName] = useState(
    initialProfile?.business_name || initialProfile?.display_name || ""
  );
  const [branchName, setBranchName] = useState(
    initialProfile?.branch_name || "สำนักงานใหญ่"
  );
  const [taxId, setTaxId] = useState(initialProfile?.tax_id || "");
  const [isVatRegistered, setIsVatRegistered] = useState(
    Boolean(initialProfile?.is_vat_registered)
  );
  const [businessPhone, setBusinessPhone] = useState(
    initialProfile?.business_phone || initialProfile?.tel || ""
  );
  const [businessEmail, setBusinessEmail] = useState(
    initialProfile?.business_email || ""
  );
  const [businessAddress, setBusinessAddress] = useState(
    initialProfile?.business_address || initialProfile?.address || ""
  );
  const [businessLogoUrl, setBusinessLogoUrl] = useState(
    initialProfile?.business_logo_url || ""
  );
  const [pendingLogoFile, setPendingLogoFile] = useState<File | null>(null);
  const [isOptimizingLogo, setIsOptimizingLogo] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [signatureUrl, setSignatureUrl] = useState<string | null>(
    initialProfile?.signature_url || null
  );
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const [signerName, setSignerName] = useState(
    initialProfile?.signer_name || initialProfile?.display_name || ""
  );
  const [signerPosition, setSignerPosition] = useState(
    initialProfile?.signer_position || ""
  );

  const [bankName, setBankName] = useState(
    initialProfile?.bank_info?.bank_name || ""
  );
  const [accountName, setAccountName] = useState(
    initialProfile?.bank_info?.account_name || ""
  );
  const [accountNumber, setAccountNumber] = useState(
    initialProfile?.bank_info?.account_number || ""
  );
  const [promptpay, setPromptpay] = useState(
    initialProfile?.bank_info?.promptpay || ""
  );

  const [defaultVatRate, setDefaultVatRate] = useState(
    String(initialProfile?.default_vat_rate ?? 7)
  );
  const [defaultWhtRate, setDefaultWhtRate] = useState(
    String(initialProfile?.default_wht_rate ?? 0)
  );
  const [qtPrefix, setQtPrefix] = useState(initialProfile?.qt_prefix || "QT");
  const [blPrefix, setBlPrefix] = useState(initialProfile?.bl_prefix || "BL");
  const [rcPrefix, setRcPrefix] = useState(initialProfile?.rc_prefix || "RC");

  // Upload & Optimize State
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [optimizedInfo, setOptimizedInfo] = useState<OptimizedImageResult | null>(
    null
  );
  const [uploadPendingFile, setUploadPendingFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  // จัดการเมื่อผู้ใช้เลือกไฟล์ภาพ
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      Swal.fire("ชนิดไฟล์ไม่ถูกต้อง", "กรุณาเลือกไฟล์รูปภาพเท่านั้น", "error");
      return;
    }

    try {
      setIsOptimizing(true);
      const result = await optimizeImageToWebP(file, {
        maxWidth: 512,
        maxHeight: 512,
        quality: 0.85,
        fileNamePrefix: "avatar",
      });

      setOptimizedInfo(result);
      setUploadPendingFile(result.file);
      setAvatarUrl(result.previewUrl);
      setAvatarType("upload");
    } catch (err: any) {
      console.error("Optimization failed:", err);
      Swal.fire(
        "ไม่สามารถแปลงรูปภาพได้",
        err?.message || "เกิดข้อผิดพลาดในการประมวลผลรูปภาพ",
        "error"
      );
    } finally {
      setIsOptimizing(false);
    }
  };

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      Swal.fire("ชนิดไฟล์ไม่ถูกต้อง", "กรุณาเลือกไฟล์รูปภาพเท่านั้น", "error");
      return;
    }
    try {
      setIsOptimizingLogo(true);
      const result = await optimizeImageToWebP(file, {
        maxWidth: 512,
        maxHeight: 512,
        quality: 0.9,
        fileNamePrefix: "logo",
      });
      setPendingLogoFile(result.file);
      setBusinessLogoUrl(result.previewUrl);
    } catch (err: any) {
      Swal.fire("ไม่สามารถแปลงโลโก้ได้", err?.message || "เกิดข้อผิดพลาด", "error");
    } finally {
      setIsOptimizingLogo(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    if (!displayName.trim()) {
      Swal.fire("กรุณาระบุชื่อ", "ชื่อที่แสดง (Display Name) จะต้องไม่เว้นว่าง", "warning");
      return;
    }

    if (entityType === "company" && !businessName.trim()) {
      Swal.fire(
        "กรุณาระบุชื่อบริษัท",
        "เมื่อเลือกประเภทบริษัท / นิติบุคคล จำเป็นต้องกรอกชื่อบริษัท",
        "warning"
      );
      return;
    }

    setIsSaving(true);
    try {
        let finalAvatarUrl = avatarUrl;

        // ถ้ามีไฟล์ใหม่ที่รออัปโหลด
        if (avatarType === "upload" && uploadPendingFile) {
          const uploadData = new FormData();
          uploadData.append("file", uploadPendingFile);

          const uploadRes = await uploadAvatarFile(uploadData);
          if (uploadRes.success && uploadRes.filePath) {
            finalAvatarUrl = uploadRes.filePath;
          }
        }

        // อัปโหลดโลโก้ร้านถ้ามีไฟล์ใหม่
        let finalLogoUrl = businessLogoUrl;
        if (pendingLogoFile) {
          const logoForm = new FormData();
          logoForm.append("file", pendingLogoFile);
          logoForm.append("kind", "logo");
          const logoRes = await uploadBusinessAsset(logoForm);
          if (logoRes.success) finalLogoUrl = logoRes.publicUrl;
        }

        // อัปโหลดลายเซ็นถ้ามีการวาดใหม่ (data:image/png;base64,...)
        let finalSignatureUrl = signatureUrl || undefined;
        if (signatureDataUrl && signatureDataUrl.startsWith("data:image/")) {
          const blob = await (await fetch(signatureDataUrl)).blob();
          const sigFile = new File([blob], "signature.png", { type: "image/png" });
          const sigForm = new FormData();
          sigForm.append("file", sigFile);
          sigForm.append("kind", "signature");
          const sigRes = await uploadBusinessAsset(sigForm);
          if (sigRes.success) finalSignatureUrl = sigRes.publicUrl;
        } else if (signatureDataUrl === null && !signatureUrl) {
          finalSignatureUrl = "";
        }

        await updateProfile({
          display_name: displayName.trim(),
          avatar_type: avatarType,
          avatar_icon: avatarIcon,
          avatar_url: finalAvatarUrl,
          instagram_url: instagramUrl,
          facebook_url: facebookUrl,
          youtube_url: youtubeUrl,
          tiktok_url: tiktokUrl,
          entity_type: entityType,
          business_name: businessName,
          branch_name: entityType === "company" ? branchName : "",
          tax_id: taxId,
          is_vat_registered: entityType === "company" ? isVatRegistered : false,
          business_phone: businessPhone,
          business_email: businessEmail,
          business_address: businessAddress,
          business_logo_url: finalLogoUrl,
          signature_url: finalSignatureUrl,
          signer_name: signerName,
          signer_position: signerPosition,
          bank_info: {
            bank_name: bankName,
            account_name: accountName,
            account_number: accountNumber,
            promptpay,
          },
          default_vat_rate: Number(defaultVatRate) || 0,
          default_wht_rate: Number(defaultWhtRate) || 0,
          qt_prefix: qtPrefix,
          bl_prefix: blPrefix,
          rc_prefix: rcPrefix,
        });

        setPendingLogoFile(null);
        setBusinessLogoUrl(finalLogoUrl);
        if (finalSignatureUrl !== undefined) {
          setSignatureUrl(finalSignatureUrl || null);
        }
        setSignatureDataUrl(null);
        setUploadPendingFile(null);
        setAvatarUrl(finalAvatarUrl);
        setOptimizedInfo(null);

        await Swal.fire({
          title: "บันทึกสำเร็จ!",
          text: "ข้อมูลโปรไฟล์ของคุณได้รับการอัปเดตเรียบร้อยแล้ว",
          icon: "success",
          timer: 1800,
          showConfirmButton: false,
        });

        router.refresh();
      } catch (err: any) {
        Swal.fire(
          "เกิดข้อผิดพลาด",
          err?.message || "ไม่สามารถบันทึกข้อมูลได้",
          "error"
        );
      } finally {
        setIsSaving(false);
      }
  };

  const isBusy = isSaving || isPending || isOptimizing || isOptimizingLogo;

  const socialCount = [instagramUrl, facebookUrl, youtubeUrl, tiktokUrl].filter((u) =>
    Boolean(u.trim())
  ).length;

  // Preserve drawn signature when switching away from and back to the business tab
  const tabSignatureValue = useMemo(
    () => signatureDataUrl || signatureUrl,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeCategory, signatureUrl]
  );

  const categories: {
    id: ProfileCategory;
    title: string;
    description: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
  }[] = [
    {
      id: "profile",
      title: "โปรไฟล์",
      description: "ตัวอย่างบนบอร์ด, ชื่อที่แสดง, รูปโปรไฟล์",
      icon: User,
    },
    {
      id: "social",
      title: "ช่องทางโซเชียลมีเดีย",
      description: "Instagram, Facebook, YouTube, TikTok",
      icon: Share2,
      badge: `${socialCount}/4`,
    },
    {
      id: "business",
      title: "ข้อมูลเอกสารธุรกิจ",
      description: "ใบเสนอราคา / ใบวางบิล / ใบเสร็จ",
      icon: FileText,
      badge: entityType === "company" ? "นิติบุคคล" : "บุคคลธรรมดา",
    },
  ];

  return (
    <div
      className={cn(
        "container mx-auto px-4 sm:px-8 py-6 sm:py-9 max-w-6xl flex flex-col gap-6 border-2 rounded-3xl relative bg-card/40",
        isBusy && "cursor-not-allowed"
      )}
    >
      <form
        noValidate
        onSubmit={handleSubmit}
        className={cn(
          "flex flex-col gap-6",
          isBusy && "pointer-events-none opacity-70 select-none"
        )}
      >
        {/* Page Header with Single Save Button */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-5 border-b">
          <div>
            <h1 className="flex items-center text-xl sm:text-2xl font-bold tracking-tight text-foreground">
              <User className="mr-2.5 w-6 h-6 sm:w-7 sm:h-7 text-foreground" />
              ตั้งค่าโปรไฟล์และข้อมูลธุรกิจ
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              เลือกหมวดหมู่ด้านซ้ายเพื่อดูและแก้ไขข้อมูล จากนั้นกดบันทึกข้อมูล
            </p>
          </div>

          <Button
            type="submit"
            disabled={isBusy}
            className="text-white gap-2 font-medium shrink-0 w-full sm:w-auto"
          >
            {isBusy ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {isOptimizing || isOptimizingLogo ? "กำลังประมวลผลรูป..." : "กำลังบันทึก..."}
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                บันทึกข้อมูล
              </>
            )}
          </Button>
        </div>

        {/* Mobile / Tablet Category Tabs */}
        <div className="flex lg:hidden gap-2 overflow-x-auto pb-1 -mx-1 px-1">
          {categories.map((cat) => {
            const Icon = cat.icon;
            const isActive = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleCategoryChange(cat.id)}
                className={cn(
                  "flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-semibold whitespace-nowrap transition-all shrink-0 cursor-pointer",
                  isActive
                    ? "bg-primary text-primary-foreground border-primary shadow-sm"
                    : "bg-background text-muted-foreground border-border hover:text-foreground hover:bg-muted/50"
                )}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{cat.title}</span>
                {cat.badge && (
                  <span
                    className={cn(
                      "px-1.5 py-0.5 rounded-md text-[10px] font-medium",
                      isActive
                        ? "bg-primary-foreground/20 text-primary-foreground"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    {cat.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Main Layout: Desktop Category Sidebar + Active Category Content */}
        <div className="flex flex-col lg:flex-row gap-6 lg:gap-8 items-start">
          {/* Desktop Left Sidebar Navigation */}
          <aside className="hidden lg:flex flex-col gap-2 w-72 shrink-0 sticky top-24">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground px-2 mb-1">
              หมวดหมู่การตั้งค่า
            </p>
            {categories.map((cat) => {
              const Icon = cat.icon;
              const isActive = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleCategoryChange(cat.id)}
                  className={cn(
                    "w-full flex items-center gap-3 p-3.5 rounded-2xl border text-left transition-all cursor-pointer group",
                    isActive
                      ? "bg-background border-primary/50 shadow-sm ring-1 ring-primary/20"
                      : "bg-transparent border-transparent hover:bg-muted/60 hover:border-border/60"
                  )}
                >
                  <div
                    className={cn(
                      "w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors",
                      isActive
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "bg-muted text-muted-foreground group-hover:text-foreground"
                    )}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          "text-sm font-bold truncate",
                          isActive ? "text-foreground" : "text-foreground/85"
                        )}
                      >
                        {cat.title}
                      </span>
                      {cat.badge && (
                        <Badge
                          variant={isActive ? "default" : "secondary"}
                          className="text-[10px] px-1.5 py-0 h-5 shrink-0 font-medium"
                        >
                          {cat.badge}
                        </Badge>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                      {cat.description}
                    </p>
                  </div>
                  <ChevronRight
                    className={cn(
                      "w-4 h-4 shrink-0 transition-transform",
                      isActive
                        ? "text-primary translate-x-0.5"
                        : "text-muted-foreground/50 group-hover:text-muted-foreground"
                    )}
                  />
                </button>
              );
            })}
          </aside>

          {/* Right Content Panel */}
          <div className="flex-1 w-full min-w-0 space-y-6">
            {/* ==================== CATEGORY 1: โปรไฟล์ ==================== */}
            {activeCategory === "profile" && (
              <div className="space-y-6 animate-in fade-in-50 duration-200">
                {/* 1.1 ตัวอย่างการแสดงผลบนบอร์ด */}
                <Card className="overflow-hidden">
                  <CardHeader className="pb-3 border-b bg-muted/30">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Eye className="w-5 h-5 text-primary" />
                        <div>
                          <CardTitle className="text-base font-bold">
                            ตัวอย่างการแสดงผลบนบอร์ด
                          </CardTitle>
                          <CardDescription className="text-xs mt-0.5">
                            ข้อมูลนี้จะปรากฏเมื่อสมาชิกท่านอื่นกดดูโปรไฟล์ของคุณ
                          </CardDescription>
                        </div>
                      </div>
                      <Badge variant="outline" className="text-[11px] shrink-0">
                        Live Preview
                      </Badge>
                    </div>
                  </CardHeader>

                  <CardContent className="pt-6 pb-6">
                    <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5 p-4 rounded-2xl bg-muted/30 border">
                      <div className="relative shrink-0">
                        <AvatarDisplay
                          avatarType={avatarType}
                          avatarIcon={avatarIcon}
                          avatarUrl={avatarUrl}
                          name={displayName}
                          size="2xl"
                          showBorder
                        />
                      </div>

                      <div className="flex-1 text-center sm:text-left min-w-0">
                        <h3 className="text-xl font-bold text-card-foreground truncate">
                          {displayName || "ชื่อผู้ใช้งาน"}
                        </h3>
                        <p className="text-xs text-muted-foreground font-mono mt-0.5">
                          @{initialProfile?.username || "username"}
                        </p>

                        {/* Social pills preview */}
                        <div className="flex items-center gap-1.5 mt-3.5 flex-wrap justify-center sm:justify-start">
                          {instagramUrl && (
                            <span className="text-[11px] px-2.5 py-0.5 rounded-md bg-pink-500/10 text-pink-700 dark:text-pink-400 font-medium border border-pink-500/20">
                              Instagram
                            </span>
                          )}
                          {facebookUrl && (
                            <span className="text-[11px] px-2.5 py-0.5 rounded-md bg-blue-500/10 text-blue-700 dark:text-blue-400 font-medium border border-blue-500/20">
                              Facebook
                            </span>
                          )}
                          {youtubeUrl && (
                            <span className="text-[11px] px-2.5 py-0.5 rounded-md bg-red-500/10 text-red-700 dark:text-red-400 font-medium border border-red-500/20">
                              YouTube
                            </span>
                          )}
                          {tiktokUrl && (
                            <span className="text-[11px] px-2.5 py-0.5 rounded-md bg-muted text-foreground font-medium border border-border">
                              TikTok
                            </span>
                          )}
                          {socialCount === 0 && (
                            <button
                              type="button"
                              onClick={() => handleCategoryChange("social")}
                              className="text-[11px] text-muted-foreground hover:text-primary underline-offset-2 hover:underline cursor-pointer"
                            >
                              + เพิ่มช่องทางโซเชียลมีเดีย
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* 1.2 ชื่อที่แสดง (Display Name) */}
                <Card>
                  <CardHeader className="pb-3">
                    <div className="flex items-center gap-2">
                      <User className="w-5 h-5 text-foreground" />
                      <div>
                        <CardTitle className="text-base font-bold">
                          ชื่อที่แสดง (Display Name) <span className="text-rose-500">*</span>
                        </CardTitle>
                        <CardDescription className="text-xs mt-0.5">
                          ชื่อนี้จะปรากฏให้คนอื่นเห็นบนกระดานสนทนาและในความคิดเห็น
                        </CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <Input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="เช่น ณัฐวัฒน์, John Doe..."
                      required
                    />
                  </CardContent>
                </Card>

                {/* 1.3 รูปภาพโปรไฟล์ (Avatar) */}
                <Card>
                  <CardHeader className="pb-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <SquareUser className="w-5 h-5 text-foreground" />
                        <CardTitle className="text-base font-bold">
                          รูปภาพโปรไฟล์ (Avatar)
                        </CardTitle>
                      </div>

                      {/* Mode Switcher */}
                      <div className="flex p-1 bg-muted rounded-lg text-xs font-medium self-start sm:self-auto">
                        <button
                          type="button"
                          onClick={() => setAvatarType("icon")}
                          className={cn(
                            "px-3 py-1.5 rounded-md transition-colors cursor-pointer",
                            avatarType === "icon"
                              ? "bg-background text-foreground shadow-xs font-semibold"
                              : "text-muted-foreground hover:text-foreground"
                          )}
                        >
                          เลือก Icon Preset
                        </button>
                        <button
                          type="button"
                          onClick={() => setAvatarType("upload")}
                          className={cn(
                            "px-3 py-1.5 rounded-md transition-colors cursor-pointer",
                            avatarType === "upload"
                              ? "bg-background text-foreground shadow-xs font-semibold"
                              : "text-muted-foreground hover:text-foreground"
                          )}
                        >
                          อัปโหลดรูปภาพตัวเอง
                        </button>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    {/* TAB 1: Icon Preset Selection */}
                    {avatarType === "icon" && (
                      <div className="space-y-3">
                        <p className="text-xs text-muted-foreground">
                          คลิกเลือกไอคอนเพื่อใช้เป็นตัวแทนโปรไฟล์ของคุณ:
                        </p>
                        <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2.5 max-h-72 overflow-y-auto p-3 bg-muted/40 rounded-xl border">
                          {AVATAR_PRESETS.map((preset) => {
                            const isSelected = avatarIcon === preset.name;
                            return (
                              <button
                                key={preset.name}
                                type="button"
                                onClick={() => setAvatarIcon(preset.name)}
                                className={cn(
                                  "p-2 rounded-md flex flex-col items-center justify-center gap-1.5 transition-colors text-center relative group border cursor-pointer",
                                  isSelected
                                    ? "border-primary bg-background shadow-xs ring-1 ring-primary"
                                    : "border-transparent bg-background/50 hover:bg-background hover:border-border"
                                )}
                                title={preset.label}
                              >
                                <div
                                  className={cn(
                                    "w-10 h-10 rounded-full bg-gradient-to-br flex items-center justify-center text-white shadow-xs shrink-0 transition-transform group-hover:scale-105",
                                    preset.bgGradient || "from-slate-700 to-slate-900"
                                  )}
                                >
                                  <QualityIconRenderer
                                    iconName={preset.name}
                                    className="w-5 h-5 text-white drop-shadow-xs"
                                  />
                                </div>
                                <span className="text-[10px] font-medium text-muted-foreground truncate w-full">
                                  {preset.label.split(" ")[0]}
                                </span>
                                {isSelected && (
                                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-xs">
                                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* TAB 2: Upload Own Image with WebP Optimizer */}
                    {avatarType === "upload" && (
                      <div className="space-y-4">
                        <input
                          type="file"
                          ref={fileInputRef}
                          accept="image/png,image/jpeg,image/webp,image/gif,image/heic"
                          onChange={handleFileChange}
                          className="hidden"
                        />

                        <div
                          onClick={() => fileInputRef.current?.click()}
                          className="border-2 border-dashed border-border hover:border-primary/50 bg-muted/20 hover:bg-muted/40 rounded-xl p-6 text-center cursor-pointer transition flex flex-col items-center justify-center gap-2 group"
                        >
                          <div className="w-12 h-12 rounded-xl bg-muted text-foreground flex items-center justify-center group-hover:scale-110 transition">
                            <Upload className="w-6 h-6" />
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-foreground">
                              คลิกเพื่อเลือกไฟล์รูปภาพ หรือลากมาวางที่นี่
                            </p>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              รองรับ PNG, JPG, WebP (ระบบจะแปลงและ Optimize เป็น .webp อัตโนมัติ)
                            </p>
                          </div>
                        </div>

                        {isOptimizing && (
                          <div className="p-4 rounded-xl bg-muted border border-border text-foreground text-xs flex items-center gap-2 animate-pulse">
                            <Loader2 className="w-4 h-4 animate-spin text-primary" />
                            <span>กำลังประมวลผลรูปภาพและแปลงเป็น .webp...</span>
                          </div>
                        )}

                        {optimizedInfo && !isOptimizing && (
                          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-800 dark:text-emerald-300 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                                <Check className="w-4 h-4" />
                              </div>
                              <div>
                                <p className="font-bold">Optimize เป็น .webp สำเร็จ!</p>
                                <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                                  ขนาดเดิม {optimizedInfo.originalSizeKB} KB ➔ ลดเหลือ{" "}
                                  <span className="font-extrabold">
                                    {optimizedInfo.optimizedSizeKB} KB
                                  </span>{" "}
                                  (ลดขนาดลง {optimizedInfo.reductionPercentage}%)
                                </p>
                              </div>
                            </div>
                            <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 font-semibold text-[11px] self-start sm:self-center">
                              WebP 512x512
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            )}

            {/* ==================== CATEGORY 2: ช่องทางโซเชียลมีเดีย ==================== */}
            {activeCategory === "social" && (
              <div className="space-y-6 animate-in fade-in-50 duration-200">
                <Card>
                  <CardHeader className="pb-4 border-b bg-muted/30">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <ExternalLink className="w-5 h-5 text-primary" />
                        <div>
                          <CardTitle className="text-base font-bold">
                            ช่องทางโซเชียลมีเดีย (Social Links)
                          </CardTitle>
                          <CardDescription className="text-xs mt-0.5">
                            กรอกลิงก์โปรไฟล์ของคุณเพื่อให้ผู้ติดตามสามารถเข้าถึงได้เมื่อคลิกที่โปรไฟล์ของคุณ
                          </CardDescription>
                        </div>
                      </div>
                      <Badge variant="secondary" className="text-xs shrink-0">
                        เชื่อมต่อแล้ว {socialCount}/4
                      </Badge>
                    </div>
                  </CardHeader>

                  <CardContent className="pt-6 space-y-6">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Instagram */}
                      <div className="space-y-1.5">
                        <Label className="text-xs flex items-center justify-between">
                          <span className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-pink-500" />
                            <span>Instagram</span>
                          </span>
                          {instagramUrl && (
                            <a
                              href={instagramUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] text-primary hover:underline inline-flex items-center gap-0.5"
                            >
                              ทดสอบลิงก์
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </Label>
                        <Input
                          type="url"
                          value={instagramUrl}
                          onChange={(e) => setInstagramUrl(e.target.value)}
                          placeholder="https://instagram.com/yourname"
                        />
                      </div>

                      {/* Facebook */}
                      <div className="space-y-1.5">
                        <Label className="text-xs flex items-center justify-between">
                          <span className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-blue-600" />
                            <span>Facebook</span>
                          </span>
                          {facebookUrl && (
                            <a
                              href={facebookUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] text-primary hover:underline inline-flex items-center gap-0.5"
                            >
                              ทดสอบลิงก์
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </Label>
                        <Input
                          type="url"
                          value={facebookUrl}
                          onChange={(e) => setFacebookUrl(e.target.value)}
                          placeholder="https://facebook.com/yourname"
                        />
                      </div>

                      {/* YouTube */}
                      <div className="space-y-1.5">
                        <Label className="text-xs flex items-center justify-between">
                          <span className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-red-600" />
                            <span>YouTube</span>
                          </span>
                          {youtubeUrl && (
                            <a
                              href={youtubeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] text-primary hover:underline inline-flex items-center gap-0.5"
                            >
                              ทดสอบลิงก์
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </Label>
                        <Input
                          type="url"
                          value={youtubeUrl}
                          onChange={(e) => setYoutubeUrl(e.target.value)}
                          placeholder="https://youtube.com/@channel"
                        />
                      </div>

                      {/* TikTok */}
                      <div className="space-y-1.5">
                        <Label className="text-xs flex items-center justify-between">
                          <span className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-foreground" />
                            <span>TikTok</span>
                          </span>
                          {tiktokUrl && (
                            <a
                              href={tiktokUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] text-primary hover:underline inline-flex items-center gap-0.5"
                            >
                              ทดสอบลิงก์
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </Label>
                        <Input
                          type="url"
                          value={tiktokUrl}
                          onChange={(e) => setTiktokUrl(e.target.value)}
                          placeholder="https://tiktok.com/@username"
                        />
                      </div>
                    </div>

                    {/* Preview strip */}
                    <div className="p-4 rounded-xl bg-muted/40 border space-y-2">
                      <p className="text-xs font-medium text-muted-foreground">
                        ป้ายช่องทางที่จะแสดงบนโปรไฟล์ของคุณ:
                      </p>
                      <div className="flex items-center gap-2 flex-wrap">
                        {instagramUrl && (
                          <span className="text-xs px-2.5 py-1 rounded-md bg-pink-500/10 text-pink-700 dark:text-pink-400 font-medium border border-pink-500/20">
                            Instagram
                          </span>
                        )}
                        {facebookUrl && (
                          <span className="text-xs px-2.5 py-1 rounded-md bg-blue-500/10 text-blue-700 dark:text-blue-400 font-medium border border-blue-500/20">
                            Facebook
                          </span>
                        )}
                        {youtubeUrl && (
                          <span className="text-xs px-2.5 py-1 rounded-md bg-red-500/10 text-red-700 dark:text-red-400 font-medium border border-red-500/20">
                            YouTube
                          </span>
                        )}
                        {tiktokUrl && (
                          <span className="text-xs px-2.5 py-1 rounded-md bg-muted text-foreground font-medium border border-border">
                            TikTok
                          </span>
                        )}
                        {socialCount === 0 && (
                          <span className="text-xs text-muted-foreground italic">
                            ยังไม่ได้ระบุลิงก์โซเชียลมีเดีย
                          </span>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}

            {/* ==================== CATEGORY 3: ข้อมูลสำหรับออกเอกสารธุรกิจ ==================== */}
            {activeCategory === "business" && (
              <div className="space-y-6 animate-in fade-in-50 duration-200">
                {/* 3.1 ประเภทผู้ประกอบการ & ข้อมูลกิจการ */}
                <Card>
                  <CardHeader className="pb-4 border-b bg-muted/30">
                    <div className="flex items-center gap-2">
                      <FileText className="w-5 h-5 text-primary" />
                      <div>
                        <CardTitle className="text-base font-bold">
                          ข้อมูลสำหรับออกเอกสารธุรกิจ (ใบเสนอราคา / ใบวางบิล / ใบเสร็จ)
                        </CardTitle>
                        <CardDescription className="text-xs mt-0.5">
                          ข้อมูลส่วนนี้จะถูกนำไปแสดงที่ส่วนหัว (Header) และท้ายกระดาษ (Footer) ของเอกสาร
                        </CardDescription>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="pt-6 space-y-6">
                    {/* เลือกประเภทผู้ประกอบการ */}
                    <div className="space-y-2">
                      <Label className="text-xs font-semibold">ประเภทผู้ประกอบการ</Label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => setEntityType("individual")}
                          className={cn(
                            "flex items-center gap-3 p-3.5 rounded-xl border-2 text-left transition-all cursor-pointer",
                            entityType === "individual"
                              ? "border-primary bg-primary/5 text-foreground shadow-xs"
                              : "border-border hover:border-muted-foreground/40 text-muted-foreground hover:text-foreground"
                          )}
                        >
                          <UserCheck className="w-5 h-5 shrink-0 text-primary" />
                          <div>
                            <p className="text-xs font-bold text-foreground">
                              บุคคลธรรมดา (ค่าเริ่มต้น)
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              ฟรีแลนซ์ / ร้านค้าทั่วไป
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEntityType("company")}
                          className={cn(
                            "flex items-center gap-3 p-3.5 rounded-xl border-2 text-left transition-all cursor-pointer",
                            entityType === "company"
                              ? "border-primary bg-primary/5 text-foreground shadow-xs"
                              : "border-border hover:border-muted-foreground/40 text-muted-foreground hover:text-foreground"
                          )}
                        >
                          <Building2 className="w-5 h-5 shrink-0 text-primary" />
                          <div>
                            <p className="text-xs font-bold text-foreground">
                              บริษัท / นิติบุคคล
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              ระบุสาขา, Tax ID 13 หลัก, VAT
                            </p>
                          </div>
                        </button>
                      </div>
                    </div>

                    {/* โลโก้ร้าน & ชื่อร้าน/บริษัท */}
                    <div className="flex flex-col sm:flex-row gap-4 items-start">
                      <div className="flex flex-col items-center gap-2">
                        <div
                          onClick={() => logoInputRef.current?.click()}
                          className="w-24 h-24 rounded-xl border-2 border-dashed border-border bg-muted/30 flex items-center justify-center overflow-hidden cursor-pointer hover:border-primary/60 transition-colors"
                        >
                          {businessLogoUrl ? (
                            <img
                              src={businessLogoUrl}
                              alt="Business Logo"
                              className="w-full h-full object-contain p-1"
                            />
                          ) : (
                            <div className="flex flex-col items-center text-muted-foreground text-[11px] text-center px-2">
                              <ImagePlus className="w-5 h-5 mb-1" />
                              <span>โลโก้ร้าน</span>
                            </div>
                          )}
                        </div>
                        <input
                          ref={logoInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handleLogoFileChange}
                          className="hidden"
                        />
                        {businessLogoUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setBusinessLogoUrl("");
                              setPendingLogoFile(null);
                            }}
                            className="text-[11px] text-destructive hover:underline cursor-pointer"
                          >
                            ลบโลโก้
                          </button>
                        )}
                      </div>

                      <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5 sm:col-span-2">
                          <Label className="text-xs">
                            {entityType === "company" ? (
                              <>
                                ชื่อบริษัท / นิติบุคคล <span className="text-rose-500">*</span>
                              </>
                            ) : (
                              "ชื่อร้านค้า / ชื่อ-นามสกุล ผู้ออกเอกสาร"
                            )}
                          </Label>
                          <Input
                            value={businessName}
                            onChange={(e) => setBusinessName(e.target.value)}
                            placeholder={
                              entityType === "company"
                                ? "เช่น บริษัท เอ็นเจ โซลูชั่น จำกัด"
                                : "เช่น สตูดิโอออกแบบ / นายสมชาย ใจดี"
                            }
                          />
                        </div>

                        {entityType === "company" && (
                          <div className="space-y-1.5">
                            <Label className="text-xs">สาขา</Label>
                            <Input
                              value={branchName}
                              onChange={(e) => setBranchName(e.target.value)}
                              placeholder="สำนักงานใหญ่ หรือ สาขาที่ 00001"
                            />
                          </div>
                        )}

                        <div
                          className={cn(
                            "space-y-1.5",
                            entityType === "individual" && "sm:col-span-2"
                          )}
                        >
                          <Label className="text-xs">
                            {entityType === "company"
                              ? "เลขประจำตัวผู้เสียภาษี (13 หลัก)"
                              : "เลขประจำตัวผู้เสียภาษี / บัตรประชาชน (ถ้ามี)"}
                          </Label>
                          <Input
                            value={taxId}
                            onChange={(e) => setTaxId(e.target.value)}
                            placeholder="01055XXXXXXXX"
                          />
                        </div>

                        {entityType === "company" && (
                          <div className="sm:col-span-2 flex items-center gap-2 pt-1">
                            <input
                              id="isVatRegistered"
                              type="checkbox"
                              checked={isVatRegistered}
                              onChange={(e) => setIsVatRegistered(e.target.checked)}
                              className="h-4 w-4 rounded border-border accent-primary"
                            />
                            <Label htmlFor="isVatRegistered" className="text-xs cursor-pointer">
                              จดทะเบียนภาษีมูลค่าเพิ่ม (VAT 7%)
                            </Label>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* ข้อมูลติดต่อ & ที่อยู่ */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t">
                      <div className="space-y-1.5">
                        <Label className="text-xs">เบอร์โทรศัพท์ติดต่อ</Label>
                        <Input
                          value={businessPhone}
                          onChange={(e) => setBusinessPhone(e.target.value)}
                          placeholder="08X-XXX-XXXX"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">อีเมล</Label>
                        <Input
                          type="email"
                          value={businessEmail}
                          onChange={(e) => setBusinessEmail(e.target.value)}
                          placeholder="contact@yourbusiness.com"
                        />
                      </div>
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label className="text-xs">ที่อยู่ออกเอกสาร</Label>
                        <textarea
                          rows={2}
                          value={businessAddress}
                          onChange={(e) => setBusinessAddress(e.target.value)}
                          placeholder="เลขที่ อาคาร ถนน แขวง/ตำบล เขต/อำเภอ จังหวัด รหัสไปรษณีย์"
                          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* 3.2 ข้อมูลรับชำระเงิน */}
                <Card>
                  <CardHeader className="pb-3">
                    <div className="flex items-center gap-2">
                      <Landmark className="w-5 h-5 text-foreground" />
                      <div>
                        <CardTitle className="text-base font-bold">
                          ข้อมูลรับชำระเงิน
                        </CardTitle>
                        <CardDescription className="text-xs mt-0.5">
                          แสดงท้ายใบเสนอราคา / ใบวางบิล เพื่อความสะดวกในการโอนเงิน
                        </CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs">ธนาคาร</Label>
                        <Input
                          value={bankName}
                          onChange={(e) => setBankName(e.target.value)}
                          placeholder="เช่น กสิกรไทย"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">ชื่อบัญชี</Label>
                        <Input
                          value={accountName}
                          onChange={(e) => setAccountName(e.target.value)}
                          placeholder="ชื่อบัญชีผู้รับเงิน"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">เลขที่บัญชี</Label>
                        <Input
                          value={accountNumber}
                          onChange={(e) => setAccountNumber(e.target.value)}
                          placeholder="XXX-X-XXXXX-X"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">พร้อมเพย์ (ถ้ามี)</Label>
                        <Input
                          value={promptpay}
                          onChange={(e) => setPromptpay(e.target.value)}
                          placeholder="เบอร์โทร หรือ เลขประจำตัวผู้เสียภาษี"
                        />
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* 3.3 ตั้งค่า Prefix & ภาษีเริ่มต้น */}
                <Card>
                  <CardHeader className="pb-3">
                    <div className="flex items-center gap-2">
                      <Receipt className="w-5 h-5 text-foreground" />
                      <div>
                        <CardTitle className="text-base font-bold">
                          รหัสเอกสารและอัตราภาษีเริ่มต้น
                        </CardTitle>
                        <CardDescription className="text-xs mt-0.5">
                          กำหนดคำนำหน้าเลขที่เอกสารและค่าภาษีเริ่มต้นเมื่อสร้างเอกสารใหม่
                        </CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-[11px]">คำนำหน้าใบเสนอราคา</Label>
                        <Input value={qtPrefix} onChange={(e) => setQtPrefix(e.target.value)} />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-[11px]">คำนำหน้าใบวางบิล</Label>
                        <Input value={blPrefix} onChange={(e) => setBlPrefix(e.target.value)} />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-[11px]">คำนำหน้าใบเสร็จ</Label>
                        <Input value={rcPrefix} onChange={(e) => setRcPrefix(e.target.value)} />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-[11px]">VAT เริ่มต้น (%)</Label>
                        <Input
                          type="number"
                          step="0.01"
                          value={defaultVatRate}
                          onChange={(e) => setDefaultVatRate(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-[11px]">หัก ณ ที่จ่าย (%)</Label>
                        <Input
                          type="number"
                          step="0.01"
                          value={defaultWhtRate}
                          onChange={(e) => setDefaultWhtRate(e.target.value)}
                        />
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* 3.4 ลายเซ็นประจำร้าน */}
                <Card>
                  <CardHeader className="pb-3">
                    <div className="flex items-center gap-2">
                      <PenTool className="w-5 h-5 text-foreground" />
                      <div>
                        <CardTitle className="text-base font-bold">
                          ลายเซ็นผู้มีอำนาจลงนาม
                        </CardTitle>
                        <CardDescription className="text-xs mt-0.5">
                          วาดลายเซ็นด้วยเมาส์หรือนิ้วสำหรับใช้ท้ายเอกสาร
                        </CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <SignaturePad
                      value={tabSignatureValue}
                      onChange={(dataUrl) => {
                        setSignatureDataUrl(dataUrl);
                        if (dataUrl === null) setSignatureUrl(null);
                      }}
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs">ชื่อผู้ลงนาม</Label>
                        <Input
                          value={signerName}
                          onChange={(e) => setSignerName(e.target.value)}
                          placeholder="เช่น นายสมชาย ใจดี"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">ตำแหน่ง</Label>
                        <Input
                          value={signerPosition}
                          onChange={(e) => setSignerPosition(e.target.value)}
                          placeholder="เช่น กรรมการผู้จัดการ / ฟรีแลนซ์"
                        />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
