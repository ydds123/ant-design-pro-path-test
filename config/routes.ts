/**
 * @name umi 的路由配置
 */
export default [
  {
    path: '/user',
    layout: false,
    routes: [
      {
        path: '/user/login',
        name: 'login',
        component: './user/login',
      },
      {
        path: '/user',
        redirect: '/user/login',
      },
      {
        name: 'register-result',
        icon: 'checkCircle',
        path: '/user/register-result',
        component: './user/register-result',
      },
      {
        name: 'register',
        icon: 'userAdd',
        path: '/user/register',
        component: './user/register',
      },
      {
        name: '404',
        component: './404',
        path: '/user/*',
      },
    ],
  },
  {
    path: '/prd-preview/safety-measure',
    layout: false,
    component: './safety-measure',
  },
  {
    path: '/prd-preview/safety-measure/config-list',
    layout: false,
    component: './safety-measure/config-list',
  },
  {
    path: '/prd-preview/safety-measure/measure-edit',
    layout: false,
    component: './safety-measure/measure-edit',
  },
  {
    path: '/prd-preview/safety-measure/batch-signers',
    layout: false,
    component: './safety-measure/batch-signers',
  },
  {
    path: '/prd-preview/safety-measure/import',
    layout: false,
    component: './safety-measure/import',
  },
  {
    path: '/prd-preview/safety-measure/delete-confirm',
    layout: false,
    component: './safety-measure/delete-confirm',
  },
  {
    path: '/prd-preview/safety-measure/group-visibility',
    layout: false,
    component: './safety-measure/group-visibility',
  },
  {
    path: '/prd-preview/safety-measure/handling',
    layout: false,
    component: './safety-measure/handling',
  },
  {
    path: '/prd-preview/safety-measure/measure-add',
    layout: false,
    component: './safety-measure/measure-add',
  },
  {
    path: '/prd-preview/safety-measure/single-sign',
    layout: false,
    component: './safety-measure/single-sign',
  },
  {
    path: '/prd-preview/safety-measure/batch-sign',
    layout: false,
    component: './safety-measure/batch-sign',
  },
  {
    path: '/prd-preview/safety-measure/ticket-detail',
    layout: false,
    component: './safety-measure/ticket-detail',
  },
  {
    path: '/prd-preview/safety-measure/mobile',
    layout: false,
    component: './safety-measure/mobile',
  },
  {
    path: '/prd-preview/safety-measure/print',
    layout: false,
    component: './safety-measure/print',
  },
  {
    path: '/prd-preview/risk-response-config',
    layout: false,
    component: './risk-response-config',
  },
  {
    path: '/prd-preview/emergency-plan',
    layout: false,
    component: './emergency-plan',
  },
  {
    path: '/prd-preview/video-alarm-rule',
    layout: false,
    component: './ai-video-alarm-rule',
  },
  // ==================== 111迭代 · 低代码引擎 ====================
  {
    path: '/lowcode-engine/workflow',
    name: 'lowcode-workflow',
    icon: 'audit',
    component: './lowcode-engine/shell/WorkflowPageWrapper',
    hideInMenu: true,
  },
  {
    path: '/lowcode-engine',
    name: 'lowcode-engine',
    icon: 'setting',
    component: './lowcode-engine/shell/LowcodeWrapper',
    routes: [
      { path: '/lowcode-engine', redirect: '/lowcode-engine/console' },
      {
        path: '/lowcode-engine/console',
        component: './lowcode-engine/console',
      },
      {
        path: '/lowcode-engine/workbench',
        component: './lowcode-engine/workbench',
        hideInMenu: true,
      },
      {
        path: '/lowcode-engine/ledger/:code',
        component: './lowcode-engine/runtime/web/LedgerPage',
        hideInMenu: true,
      },
      {
        path: '/lowcode-engine/ledger/:code/record/:recordId',
        component: './lowcode-engine/runtime/web/RecordPage',
        hideInMenu: true,
      },
      {
        path: '/lowcode-engine/dedupe/:ledgerId/:fieldId',
        component: './lowcode-engine/dedupe',
        hideInMenu: true,
      },
      {
        path: '/lowcode-engine/roles',
        component: './lowcode-engine/roles',
        hideInMenu: true,
      },
      {
        path: '/lowcode-engine/app',
        component: './lowcode-engine/runtime/app/AppHome',
        hideInMenu: true,
      },
      {
        path: '/lowcode-engine/app/workflow/todo',
        component: './lowcode-engine/runtime/app/AppTodoPage',
        hideInMenu: true,
      },
      {
        path: '/lowcode-engine/app/workflow/approval/:code/:recordId',
        component: './lowcode-engine/runtime/app/AppApprovalPage',
        hideInMenu: true,
      },
      {
        path: '/lowcode-engine/app/workflow/progress/:ledgerId/:recordId',
        component: './lowcode-engine/runtime/app/AppProgressPage',
        hideInMenu: true,
      },
      {
        path: '/lowcode-engine/app/ledger/:code',
        component: './lowcode-engine/runtime/app/AppLedgerPage',
        hideInMenu: true,
      },
      {
        path: '/lowcode-engine/app/ledger/:code/record/:recordId',
        component: './lowcode-engine/runtime/app/AppRecordDetail',
        hideInMenu: true,
      },
      {
        path: '/lowcode-engine/app/preview/:ledgerId',
        component: './lowcode-engine/runtime/app/AppPreviewPage',
        hideInMenu: true,
      },
    ],
  },
  // ==================== 平台功能 ====================
  {
    path: '/safety-measure',
    name: 'safety-measure',
    icon: 'safetyCertificate',
    component: './safety-measure',
  },
  {
    path: '/risk-response-config',
    name: 'risk-response-config',
    icon: 'warning',
    component: './risk-response-config',
  },
  {
    path: '/emergency-plan',
    name: 'emergency-plan',
    icon: 'alert',
    component: './emergency-plan',
  },
  {
    path: '/gas-analysis-library',
    name: 'gas-analysis-library',
    icon: 'experiment',
    component: './gas-analysis-library',
  },
  {
    path: '/data-report-record',
    name: 'data-report-record',
    icon: 'table',
    component: './data-report-record',
  },
  {
    path: '/contractor',
    name: 'contractor',
    icon: 'team',
    routes: [
      {
        path: '/contractor',
        redirect: '/contractor/credit-basis',
      },
      {
        path: '/contractor/credit-basis',
        name: 'credit-basis',
        component: './contractor/credit-basis',
      },
      {
        path: '/contractor/credit-evaluation',
        name: 'credit-evaluation',
        component: './contractor/credit-evaluation',
      },
      {
        path: '/contractor/credit-evaluation/create',
        name: 'credit-evaluation-create',
        hideInMenu: true,
        component: './contractor/credit-evaluation/create',
      },
      {
        path: '/contractor/credit-evaluation/:id',
        name: 'credit-evaluation-detail',
        hideInMenu: true,
        component: './contractor/credit-evaluation/detail',
      },
    ],
  },
  {
    path: '/corp',
    name: 'corp',
    icon: 'build',
    routes: [
      {
        path: '/corp',
        redirect: '/corp/equipment',
      },
      {
        path: '/corp/equipment',
        name: 'equipment',
        component: './corp/equipment',
      },
    ],
  },
  {
    path: '/duty',
    name: 'duty',
    icon: 'schedule',
    routes: [
      {
        path: '/duty',
        redirect: '/duty/log',
      },
      {
        path: '/duty/log',
        name: 'duty-log',
        component: './company-duty/duty-log',
      },
    ],
  },
  {
    path: '/emergency-resource',
    name: 'emergency-resource',
    icon: 'safetyCertificate',
    routes: [
      {
        path: '/emergency-resource/supply',
        name: 'supply',
        component: './emergency-resource/supply',
      },
      {
        path: '/emergency-resource/team',
        name: 'team',
        component: './emergency-resource/team',
      },
      {
        path: '/emergency-resource/expert',
        name: 'expert',
        component: './emergency-resource/expert',
      },
      {
        path: '/emergency-resource/center',
        name: 'center',
        component: './emergency-resource/center',
      },
    ],
  },
  {
    path: '/video-alarm-rule',
    name: 'video-alarm-rule',
    icon: 'alert',
    component: './ai-video-alarm-rule',
  },
  {
    path: '/alarm-center',
    name: 'alarm-center',
    icon: 'bell',
    routes: [
      { path: '/alarm-center', redirect: '/alarm-center/stats' },
      {
        path: '/alarm-center/stats',
        name: 'alarm-stats',
        component: './alarm-center/stats',
      },
      {
        path: '/alarm-center/list',
        name: 'alarm-list',
        component: './alarm-center/index',
      },
    ],
  },
  // ==================== 112迭代 ====================
  {
    path: '/jsa-sign',
    name: 'jsa-sign',
    icon: 'safetyCertificate',
    component: './jsa-sign',
  },
  // ==================== 示例 Demo ====================
  {
    path: '/welcome',
    name: 'welcome',
    icon: 'home',
    component: './Welcome',
  },
  {
    path: '/admin',
    name: 'admin',
    icon: 'crown',
    routes: [
      {
        path: '/admin',
        redirect: '/admin/sub-page',
      },
      {
        path: '/admin/sub-page',
        name: 'sub-page',
        component: './Admin',
      },
    ],
  },
  {
    path: '/dashboard',
    name: 'dashboard',
    icon: 'dashboard',
    routes: [
      {
        path: '/dashboard',
        redirect: '/dashboard/analysis',
      },
      {
        name: 'analysis',
        icon: 'barChart',
        path: '/dashboard/analysis',
        component: './dashboard/analysis',
      },
      {
        name: 'monitor',
        icon: 'monitor',
        path: '/dashboard/monitor',
        component: './dashboard/monitor',
      },
      {
        name: 'workplace',
        icon: 'desktop',
        path: '/dashboard/workplace',
        component: './dashboard/workplace',
      },
    ],
  },
  {
    path: '/grid-dashboard',
    name: 'grid-dashboard',
    icon: 'appstore',
    component: './grid-dashboard',
  },
  {
    path: '/personnel-positioning-dashboard',
    name: 'personnel-positioning-dashboard',
    icon: 'team',
    component: './personnel-positioning-dashboard',
  },
  {
    path: '/special-work-dashboard',
    name: 'special-work-dashboard',
    icon: 'safety',
    component: './special-work-dashboard',
  },
  {
    path: '/form',
    icon: 'form',
    name: 'form',
    routes: [
      {
        path: '/form',
        redirect: '/form/basic-form',
      },
      {
        name: 'basic-form',
        icon: 'form',
        path: '/form/basic-form',
        component: './form/basic-form',
      },
      {
        name: 'step-form',
        icon: 'orderedList',
        path: '/form/step-form',
        component: './form/step-form',
      },
      {
        name: 'advanced-form',
        icon: 'profile',
        path: '/form/advanced-form',
        component: './form/advanced-form',
      },
    ],
  },
  {
    path: '/list',
    icon: 'table',
    name: 'list',
    routes: [
      {
        path: '/list/search',
        name: 'search-list',
        component: './list/search',
        routes: [
          {
            path: '/list/search',
            redirect: '/list/search/articles',
          },
          {
            name: 'articles',
            icon: 'read',
            path: '/list/search/articles',
            component: './list/search/articles',
          },
          {
            name: 'projects',
            icon: 'project',
            path: '/list/search/projects',
            component: './list/search/projects',
          },
          {
            name: 'applications',
            icon: 'appstore',
            path: '/list/search/applications',
            component: './list/search/applications',
          },
        ],
      },
      {
        path: '/list',
        redirect: '/list/table-list',
      },
      {
        name: 'table-list',
        icon: 'table',
        path: '/list/table-list',
        component: './table-list',
      },
      {
        name: 'basic-list',
        icon: 'unorderedList',
        path: '/list/basic-list',
        component: './list/basic-list',
      },
      {
        name: 'card-list',
        icon: 'creditCard',
        path: '/list/card-list',
        component: './list/card-list',
      },
    ],
  },
  {
    path: '/profile',
    name: 'profile',
    icon: 'profile',
    routes: [
      {
        path: '/profile',
        redirect: '/profile/basic',
      },
      {
        name: 'basic',
        icon: 'idcard',
        path: '/profile/basic',
        component: './profile/basic',
      },
      {
        name: 'advanced',
        icon: 'crown',
        path: '/profile/advanced',
        component: './profile/advanced',
      },
    ],
  },
  {
    name: 'result',
    icon: 'checkCircle',
    path: '/result',
    routes: [
      {
        path: '/result',
        redirect: '/result/success',
      },
      {
        name: 'success',
        icon: 'checkCircle',
        path: '/result/success',
        component: './result/success',
      },
      {
        name: 'fail',
        icon: 'closeCircle',
        path: '/result/fail',
        component: './result/fail',
      },
    ],
  },
  {
    name: 'exception',
    icon: 'warning',
    path: '/exception',
    routes: [
      {
        path: '/exception',
        redirect: '/exception/403',
      },
      {
        name: '403',
        icon: 'stop',
        path: '/exception/403',
        component: './exception/403',
      },
      {
        name: '404',
        icon: 'warning',
        path: '/exception/404',
        component: './exception/404',
      },
      {
        name: '500',
        icon: 'bug',
        path: '/exception/500',
        component: './exception/500',
      },
    ],
  },
  {
    name: 'account',
    icon: 'user',
    path: '/account',
    routes: [
      {
        path: '/account',
        redirect: '/account/center',
      },
      {
        name: 'center',
        icon: 'user',
        path: '/account/center',
        component: './account/center',
      },
      {
        name: 'settings',
        icon: 'setting',
        path: '/account/settings',
        component: './account/settings',
      },
    ],
  },
  {
    path: '/chatbot',
    name: 'chatbot',
    icon: 'robot',
    component: './chatbot',
  },
  {
    path: '/',
    redirect: '/risk-response-config',
  },
  {
    name: '404',
    component: './404',
    path: '/*',
  },
];
