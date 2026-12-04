<script setup lang="ts">
import { computed } from "vue";
import { useData } from "vitepress";
import changelog from "../../../changelog.json";

const { lang } = useData();

const kinds = [
  "added",
  "changed",
  "deprecated",
  "removed",
  "fixed",
  "security",
] as const;

const labels = {
  en: {
    added: "Added",
    changed: "Changed",
    deprecated: "Deprecated",
    removed: "Removed",
    fixed: "Fixed",
    security: "Security",
  },
  zh: {
    added: "新增",
    changed: "变更",
    deprecated: "弃用",
    removed: "移除",
    fixed: "修复",
    security: "安全",
  },
};

const releases = computed(() => {
  const chinese = lang.value.startsWith("zh");
  const locale = chinese ? "zh-CN" : "en";
  const text = chinese ? labels.zh : labels.en;

  const dateFormat = new Intl.DateTimeFormat(locale, {
    dateStyle: "long",
    timeZone: "UTC",
  });

  return changelog.releases.map((release) => ({
    version: release.version,
    date: release.date,
    dateLabel: dateFormat.format(new Date(`${release.date}T00:00:00Z`)),
    groups: kinds
      .map((kind) => ({
        kind,
        label: text[kind],
        entries: release.entries
          .filter((entry) => entry.kind === kind)
          .map((entry) => entry[chinese ? "zh" : "en"]),
      }))
      .filter((group) => group.entries.length > 0),
  }));
});
</script>

<template>
  <div class="veya-changelog">
    <section v-for="release in releases" :key="release.version">
      <h2 :id="`v${release.version}`">
        v{{ release.version }}
        <time :datetime="release.date">{{ release.dateLabel }}</time>
      </h2>
      <template v-for="group in release.groups" :key="group.kind">
        <h3>{{ group.label }}</h3>
        <ul>
          <li v-for="entry in group.entries" :key="entry">{{ entry }}</li>
        </ul>
      </template>
    </section>
  </div>
</template>

<style scoped>
.veya-changelog section + section {
  margin-top: 3rem;
}

.veya-changelog h2 time {
  display: block;
  margin-top: 0.25rem;
  color: var(--vp-c-text-2);
  font-size: 0.9rem;
  font-weight: 400;
}
</style>
