<script setup lang="ts">
import type { ApiResponse } from '~/types/auth';

const model = defineModel<string | null>({ default: null });

const props = withDefaults(
  defineProps<{
    label?: string;
    hint?: string;
    error?: string;
    required?: boolean;
    accept?: string;
    maxSizeBytes?: number;
    uploadPath?: string;
    previewUrl?: string | null;
  }>(),
  {
    accept: 'image/jpeg,image/png,image/webp',
    maxSizeBytes: 5 * 1024 * 1024,
    uploadPath: '/uploads/product-image',
    previewUrl: null,
  },
);

const emit = defineEmits<{
  uploaded: [url: string];
  removed: [];
}>();

const config = useRuntimeConfig();
const { token } = useAuth();
const { t } = useI18n();

const fieldId = useId();
const fileInputRef = ref<HTMLInputElement | null>(null);
const isDragging = ref(false);
const uploading = ref(false);
const progress = ref(0);
const localError = ref('');
const selectedFileMeta = ref<{
  name: string;
  size: number;
  type: string;
  localPreview: string | null;
} | null>(null);

const displayPreview = computed(
  () => selectedFileMeta.value?.localPreview ?? props.previewUrl ?? null,
);

const acceptedTypes = computed(() =>
  props.accept
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean),
);

/** Formats bytes into a human-readable size label (B, KB, MB). */
function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/** Validates file MIME type and size before starting upload. */
function validateFile(file: File): string | null {
  if (
    acceptedTypes.value.length > 0 &&
    !acceptedTypes.value.includes(file.type.toLowerCase())
  ) {
    return t('common.invalidFileType');
  }
  if (file.size > props.maxSizeBytes) {
    return t('common.fileTooLarge', {
      max: formatFileSize(props.maxSizeBytes),
    });
  }
  return null;
}

/** Uploads a file with real XMLHttpRequest progress tracking. */
function uploadWithProgress(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const baseUrl = String(config.public.apiBase).replace(/\/+$/, '');
    const endpoint = `${baseUrl}${props.uploadPath.startsWith('/') ? '' : '/'}${props.uploadPath}`;

    xhr.open('POST', endpoint, true);
    if (token.value) {
      xhr.setRequestHeader('Authorization', `Bearer ${token.value}`);
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        progress.value = Math.min(
          99,
          Math.round((event.loaded / event.total) * 100),
        );
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText) as ApiResponse<{
          url: string;
        }> & { message?: string };
        if (xhr.status >= 200 && xhr.status < 300 && parsed.data?.url) {
          progress.value = 100;
          resolve(parsed.data.url);
        } else {
          reject(new Error(parsed.message ?? t('common.uploadFailed')));
        }
      } catch {
        reject(new Error(t('common.uploadFailed')));
      }
    };

    xhr.onerror = () => reject(new Error(t('common.uploadNetworkError')));

    const formData = new FormData();
    formData.append('file', file);
    xhr.send(formData);
  });
}

/** Processes a chosen or dropped file, showing preview, size, and live progress. */
async function processFile(file: File) {
  localError.value = '';
  const validationError = validateFile(file);
  if (validationError) {
    localError.value = validationError;
    return;
  }

  if (selectedFileMeta.value?.localPreview) {
    URL.revokeObjectURL(selectedFileMeta.value.localPreview);
  }

  selectedFileMeta.value = {
    name: file.name,
    size: file.size,
    type: file.type,
    localPreview: file.type.startsWith('image/')
      ? URL.createObjectURL(file)
      : null,
  };

  uploading.value = true;
  progress.value = 0;
  try {
    const uploadedUrl = await uploadWithProgress(file);
    model.value = uploadedUrl;
    emit('uploaded', uploadedUrl);
  } catch (err: unknown) {
    const error = err as Error;
    localError.value = error?.message || t('common.uploadFailed');
  } finally {
    uploading.value = false;
  }
}

/** Handles native file input change events. */
function handleInputChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file) {
    void processFile(file);
  }
  input.value = '';
}

/** Handles drag-and-drop file drop events. */
function handleDrop(event: DragEvent) {
  isDragging.value = false;
  const file = event.dataTransfer?.files?.[0];
  if (file) {
    void processFile(file);
  }
}

/** Clears the uploaded file URL and local preview metadata. */
function handleRemove() {
  if (selectedFileMeta.value?.localPreview) {
    URL.revokeObjectURL(selectedFileMeta.value.localPreview);
  }
  selectedFileMeta.value = null;
  progress.value = 0;
  localError.value = '';
  model.value = null;
  emit('removed');
}

onBeforeUnmount(() => {
  if (selectedFileMeta.value?.localPreview) {
    URL.revokeObjectURL(selectedFileMeta.value.localPreview);
  }
});
</script>

<template>
  <FormField
    :label="label"
    :for-id="fieldId"
    :required="required"
    :error="localError || error"
    :hint="hint"
  >
    <input
      :id="fieldId"
      ref="fileInputRef"
      type="file"
      :accept="accept"
      class="hidden"
      @change="handleInputChange"
    />

    <!-- Dropzone -->
    <div
      class="w-full min-w-0 overflow-hidden rounded-2xl border-2 border-dashed transition-colors p-3 flex flex-col items-center justify-center gap-2.5 text-center cursor-pointer"
      :class="[
        displayPreview ? 'min-h-44' : 'min-h-44 p-5',
        isDragging
          ? 'border-primary bg-primary/5'
          : localError || error
            ? 'border-error/70 bg-error/5'
            : 'border-base-300 bg-base-200/40 hover:border-primary/60 hover:bg-base-200/70',
      ]"
      @click="fileInputRef?.click()"
      @dragover.prevent="isDragging = true"
      @dragleave.prevent="isDragging = false"
      @drop.prevent="handleDrop"
    >
      <!-- Preview State -->
      <template v-if="displayPreview">
        <div
          class="relative w-full h-44 rounded-xl overflow-hidden border border-base-300/80 bg-base-100"
        >
          <img
            :src="displayPreview"
            alt="Uploaded preview"
            class="w-full h-full object-cover"
          />
          <div
            v-if="uploading"
            class="absolute inset-0 bg-base-100/85 backdrop-blur-[1px] flex flex-col items-center justify-center gap-2 px-5"
          >
            <span class="text-xs font-semibold text-primary">
              {{ t('common.uploadingProgress', { percent: progress }) }}
            </span>
            <progress
              class="progress progress-primary w-full max-w-48 h-2"
              :value="progress"
              max="100"
            />
          </div>
        </div>
      </template>

      <!-- Empty State -->
      <template v-else>
        <div
          class="h-11 w-11 rounded-xl bg-base-100 border border-base-300/80 flex items-center justify-center text-primary shadow-xs"
        >
          <i class="fa-solid fa-cloud-arrow-up text-lg" />
        </div>
        <div class="flex flex-col gap-0.5">
          <p class="text-xs font-semibold text-base-content">
            {{ t('common.dropFileHere') }}
          </p>
          <p class="text-[11px] text-base-content/55">
            {{ t('common.orClickToBrowse') }}
          </p>
        </div>
      </template>

      <!-- Progress bar when uploading without preview -->
      <div v-if="uploading && !displayPreview" class="w-full flex flex-col gap-1">
        <div class="flex items-center justify-between text-[11px] text-base-content/70">
          <span>{{ t('common.uploadingProgress', { percent: progress }) }}</span>
          <span class="font-mono">{{ progress }}%</span>
        </div>
        <progress
          class="progress progress-primary w-full h-1.5"
          :value="progress"
          max="100"
        />
      </div>
    </div>

    <!-- Attached File Metadata Card -->
    <div
      v-if="selectedFileMeta || model"
      class="mt-2 w-full min-w-0 overflow-hidden rounded-xl border border-base-300/80 bg-base-100 px-3 py-2 flex items-center gap-2.5"
    >
      <span
        class="h-7 w-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0"
      >
        <i
          class="fa-solid text-xs"
          :class="uploading ? 'fa-spinner fa-spin' : 'fa-image'"
        />
      </span>
      <div class="flex-1 min-w-0">
        <p class="text-xs font-medium text-base-content truncate">
          {{ selectedFileMeta?.name ?? model?.split('/').pop() }}
        </p>
        <p class="text-[11px] text-base-content/55 font-mono truncate">
          <template v-if="selectedFileMeta">
            {{ formatFileSize(selectedFileMeta.size) }}
            <span v-if="!uploading && progress === 100" class="text-success ml-1">
              · 100%
            </span>
          </template>
          <template v-else>
            WebP
          </template>
        </p>
      </div>

      <div class="flex items-center gap-1 shrink-0">
        <UiButton
          type="button"
          variant="ghost"
          size="xs"
          square
          icon="fa-solid fa-arrows-rotate text-xs"
          :disabled="uploading"
          :title="t('common.replaceFile')"
          :aria-label="t('common.replaceFile')"
          @click="fileInputRef?.click()"
        />
        <UiButton
          type="button"
          variant="ghost"
          size="xs"
          square
          class="text-error hover:bg-error/10"
          icon="fa-solid fa-xmark text-xs"
          :disabled="uploading"
          :title="t('common.removeFile')"
          :aria-label="t('common.removeFile')"
          @click="handleRemove"
        />
      </div>
    </div>
  </FormField>
</template>
