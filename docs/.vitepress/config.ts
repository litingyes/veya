import { defineConfig } from "vitepress";

const base = (process.env.VEYA_DOCS_BASE ?? "/").replace(/\/?$/u, "/");
const repository = "https://github.com/litingyes/veya";
const editPattern = `${repository}/edit/release/docs/:path`;

const englishSidebar = [
  {
    text: "Introduction",
    items: [{ text: "What is Veya", link: "/guide/what-is-veya" }],
  },
  {
    text: "User guide",
    items: [
      { text: "Getting started", link: "/guide/getting-started" },
      { text: "Install the app", link: "/guide/install" },
      { text: "Instrument your app", link: "/guide/instrument-your-app" },
      { text: "The console", link: "/guide/console" },
      { text: "MCP for agents", link: "/guide/mcp" },
      { text: "The CLI", link: "/guide/cli" },
      { text: "Scenarios", link: "/guide/scenarios" },
      { text: "Context brief", link: "/guide/context" },
      { text: "Signals", link: "/guide/signals" },
      { text: "Troubleshooting", link: "/guide/troubleshooting" },
    ],
  },
  {
    text: "Design",
    items: [
      { text: "The app is the runtime", link: "/rfc/0001-app-as-runtime" },
      { text: "Decision log", link: "/decisions" },
      { text: "Roadmap", link: "/roadmap" },
    ],
  },
  {
    text: "Reference",
    items: [
      { text: "Runtime protocol 0.1", link: "/protocol" },
      { text: "Changelog", link: "/changelog" },
    ],
  },
];

const chineseSidebar = [
  {
    text: "介绍",
    items: [{ text: "什么是 Veya", link: "/zh/guide/what-is-veya" }],
  },
  {
    text: "用户指南",
    items: [
      { text: "快速开始", link: "/zh/guide/getting-started" },
      { text: "安装应用", link: "/zh/guide/install" },
      { text: "接入你的应用", link: "/zh/guide/instrument-your-app" },
      { text: "控制台", link: "/zh/guide/console" },
      { text: "面向 Agent 的 MCP", link: "/zh/guide/mcp" },
      { text: "CLI", link: "/zh/guide/cli" },
      { text: "场景", link: "/zh/guide/scenarios" },
      { text: "上下文简报", link: "/zh/guide/context" },
      { text: "信号", link: "/zh/guide/signals" },
      { text: "故障排查", link: "/zh/guide/troubleshooting" },
    ],
  },
  {
    text: "设计",
    items: [
      { text: "应用即运行时", link: "/zh/rfc/0001-app-as-runtime" },
      { text: "决策记录", link: "/zh/decisions" },
      { text: "路线图", link: "/zh/roadmap" },
    ],
  },
  {
    text: "参考",
    items: [
      { text: "运行时协议 0.1", link: "/zh/protocol" },
      { text: "更新日志", link: "/zh/changelog" },
    ],
  },
];

const searchTranslations = {
  button: {
    buttonText: "搜索",
    buttonAriaLabel: "搜索",
  },
  modal: {
    displayDetails: "显示详细列表",
    resetButtonTitle: "重置搜索",
    backButtonTitle: "关闭搜索",
    noResultsText: "没有找到结果",
    footer: {
      selectText: "选择",
      selectKeyAriaLabel: "输入",
      navigateText: "切换",
      navigateUpKeyAriaLabel: "上方向键",
      navigateDownKeyAriaLabel: "下方向键",
      closeText: "关闭",
      closeKeyAriaLabel: "esc",
    },
  },
};

export default defineConfig({
  title: "Veya",
  titleTemplate: ":title · Veya",
  description:
    "An agent development environment: the runtime an agent uses to understand, experience, evaluate and improve the software it is writing.",
  base,
  srcExclude: ["plans/**"],
  lastUpdated: true,
  head: [
    [
      "link",
      {
        rel: "icon",
        type: "image/svg+xml",
        href: `${base}veya-mark.svg`,
      },
    ],
    ["meta", { name: "theme-color", content: "#0d0f14" }],
    ["meta", { property: "og:type", content: "website" }],
    ["meta", { property: "og:site_name", content: "Veya" }],
  ],
  themeConfig: {
    logo: { src: "/veya-mark.svg", alt: "Veya" },
    siteTitle: "Veya",
    socialLinks: [{ icon: "github", link: repository }],
    search: {
      provider: "local",
      options: {
        locales: {
          zh: {
            translations: searchTranslations,
          },
        },
      },
    },
  },
  locales: {
    root: {
      label: "English",
      lang: "en",
      themeConfig: {
        nav: [
          {
            text: "Guide",
            link: "/guide/what-is-veya",
            activeMatch: "/guide/",
          },
          {
            text: "Design",
            items: [
              {
                text: "The app is the runtime",
                link: "/rfc/0001-app-as-runtime",
              },
              { text: "Decision log", link: "/decisions" },
              { text: "Roadmap", link: "/roadmap" },
            ],
          },
          {
            text: "Reference",
            link: "/protocol",
            activeMatch: "/protocol",
          },
          {
            text: "Changelog",
            link: "/changelog",
            activeMatch: "/changelog",
          },
        ],
        sidebar: englishSidebar,
        editLink: {
          pattern: editPattern,
          text: "Edit this page on GitHub",
        },
        footer: {
          message: "Released under the Apache-2.0 License.",
          copyright: "Veya contributors",
        },
        docFooter: {
          prev: "Previous",
          next: "Next",
        },
        outline: {
          level: [2, 3],
          label: "On this page",
        },
        lastUpdated: {
          text: "Updated",
          formatOptions: { dateStyle: "medium" },
        },
        darkModeSwitchLabel: "Appearance",
        lightModeSwitchTitle: "Switch to light theme",
        darkModeSwitchTitle: "Switch to dark theme",
        sidebarMenuLabel: "Menu",
        returnToTopLabel: "Return to top",
        langMenuLabel: "Change language",
        skipToContentLabel: "Skip to content",
        notFound: {
          title: "Page not found",
          quote: "This page does not exist, or it moved.",
          linkLabel: "Go to home",
          linkText: "Take me home",
        },
      },
    },
    zh: {
      label: "简体中文",
      lang: "zh-CN",
      link: "/zh/",
      title: "Veya",
      description:
        "面向 Agent 的开发环境：让 Agent 理解、体验、评估并改进它正在编写的软件。",
      themeConfig: {
        nav: [
          {
            text: "指南",
            link: "/zh/guide/what-is-veya",
            activeMatch: "/zh/guide/",
          },
          {
            text: "设计",
            items: [
              {
                text: "应用即运行时",
                link: "/zh/rfc/0001-app-as-runtime",
              },
              { text: "决策记录", link: "/zh/decisions" },
              { text: "路线图", link: "/zh/roadmap" },
            ],
          },
          {
            text: "参考",
            link: "/zh/protocol",
            activeMatch: "/zh/protocol",
          },
          {
            text: "更新日志",
            link: "/zh/changelog",
            activeMatch: "/zh/changelog",
          },
        ],
        sidebar: chineseSidebar,
        editLink: {
          pattern: editPattern,
          text: "在 GitHub 上编辑此页",
        },
        footer: {
          message: "基于 Apache-2.0 许可证发布。",
          copyright: "Veya 贡献者",
        },
        docFooter: {
          prev: "上一页",
          next: "下一页",
        },
        outline: {
          level: [2, 3],
          label: "本页目录",
        },
        lastUpdated: {
          text: "最后更新于",
          formatOptions: { dateStyle: "medium" },
        },
        darkModeSwitchLabel: "外观",
        lightModeSwitchTitle: "切换到浅色模式",
        darkModeSwitchTitle: "切换到深色模式",
        sidebarMenuLabel: "菜单",
        returnToTopLabel: "回到顶部",
        langMenuLabel: "切换语言",
        skipToContentLabel: "跳到正文",
        notFound: {
          title: "页面不存在",
          quote: "这个页面还不存在，或者已经移动。",
          linkLabel: "返回首页",
          linkText: "返回首页",
        },
      },
    },
  },
  vite: {
    server: {
      host: "127.0.0.1",
      port: 5175,
      strictPort: true,
    },
  },
});
