<template>
  <div ref="pageRoot" class="editor-page">
    <WorkspaceHeader ref="topbarRef" :active-view="activeView" :status-text="lastRunText" :error="runState.kind === 'error'" @navigate="navigateFromHeader" />

    <div ref="pageBodyRef" class="page-body" :class="{ 'sidebar-collapsed': sidebarCollapsed }">
      <aside class="sidebar">
        <button class="sidebar-item" :class="{ active: activeView === 'online' }" type="button" :title="sidebarCollapsed ? 'Code' : undefined" @click="showOnlineEditing">
          <FileTextOutlined />
          <span class="sidebar-label">Code</span>
        </button>
        <button class="sidebar-item" :class="{ active: activeView === 'history' }" type="button" :title="sidebarCollapsed ? 'History' : undefined" @click="showFuturePage('history')">
          <HistoryOutlined />
          <span class="sidebar-label">History</span>
        </button>
        <button class="sidebar-item" :class="{ active: activeView === 'help' }" type="button" :title="sidebarCollapsed ? 'Help' : undefined" @click="showFuturePage('help')">
          <QuestionCircleOutlined />
          <span class="sidebar-label">Help</span>
        </button>

        <button class="collapse-link" type="button" :title="sidebarCollapsed ? 'Expand' : 'Collapse'" @click="toggleSidebar">
          <DoubleLeftOutlined />
          <span class="collapse-label">{{ sidebarCollapsed ? "Expand" : "Collapse" }}</span>
        </button>
      </aside>

      <main v-show="activeView === 'online'" class="workspace">
        <WorkspaceImport workspace="traditional" :busy="running || fileLoading || codeSaving" @import="importWorkspace" />
        <section ref="toolbarPanelRef" class="toolbar-panel">
          <div class="toolbar-layout">
            <div class="toolbar-actions">
              <div class="run-stack">
                <button class="run-button" type="button" :disabled="running || fileLoading || codeSaving" @click="runCompilation">
                  <LoadingOutlined v-if="running" />
                  <CaretRightFilled v-else />
                  <span>{{ running ? "Running" : "Run" }}</span>
                </button>
                <div class="script-file-actions">
                  <FileOpenButton :disabled="running || fileLoading || codeSaving" @open="openScript" />
                  <FileSaveButton label="script" :disabled="running || fileLoading || codeSaving" :busy="scriptSaving" @save="saveScript()" />
                  <input ref="scriptFileInput" type="file" accept=".gs,.txt,text/plain" hidden @change="uploadScript" />
                </div>
              </div>
            </div>

            <div class="toolbar-settings">
              <div class="toolbar-fields">
                <div class="toolbar-field">
                  <label class="field-label">Algebra Type</label>
                  <a-select
                    v-model:value="form.algebraPlugins"
                    size="large"
                    class="toolbar-select"
                    :options="algebraOptions"
                    @change="markDirty"
                  />
                </div>
                <div class="toolbar-field">
                  <label class="field-label">Code Generation</label>
                  <a-select
                    v-model:value="form.codegenPlugins"
                    size="large"
                    class="toolbar-select"
                    :options="codegenOptions"
                    @change="markDirty"
                  />
                </div>
                <div class="toolbar-field">
                  <label class="field-label">Optimization</label>
                  <a-select
                    v-model:value="form.optimizationPreset"
                    size="large"
                    class="toolbar-select"
                    :options="optimizationOptions"
                    @change="markDirty"
                  />
                </div>
                <div class="toolbar-field">
                  <label class="field-label">Output Mode</label>
                  <a-select
                    v-model:value="form.outputMode"
                    size="large"
                    class="toolbar-select"
                    :options="outputModeOptions"
                    @change="markDirty"
                  />
                </div>
                <div class="toolbar-field">
                  <label class="field-label">Function Name</label>
                  <div class="function-input-wrap">
                    <a-input v-model:value="form.functionName" size="large" class="toolbar-input" @input="markDirty" />
                    <CheckOutlined v-if="functionNameValid" class="function-valid-icon" />
                    <CloseCircleOutlined v-else class="function-invalid-icon" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section class="editor-grid">
          <a-row :gutter="[16, 16]" class="editor-top-row">
            <a-col :span="24">
              <a-row :gutter="[16, 16]" class="editor-top-inner">
                <a-col :xxl="12" :xl="12" :lg="14" :md="24" :sm="24" :xs="24">
                  <article class="panel-card editor-card editor-card-large">
                    <div class="panel-header">
                      <div class="panel-title-group">
                        <div class="panel-title-line">
                          <h3>Code to Optimize</h3>
                          <InfoCircleOutlined />
                        </div>
                      </div>
                    </div>
                    <div class="monaco-editor-shell">
                      <textarea v-if="!editorReady" v-model="form.script.optimizeCode" class="editor-input" aria-label="Code to Optimize" spellcheck="false" wrap="off" @input="handleBasicInput($event, mainCursor)" @keyup="updateBasicCursor($event, mainCursor)" @click="updateBasicCursor($event, mainCursor)" @blur="finishEditorUpgrade"></textarea>
                      <div v-show="editorReady" ref="mainEditorContainer" class="monaco-editor-host"></div>
                    </div>
                    <div class="panel-footer">
                      <span>Ln {{ mainCursor.line }}, Col {{ mainCursor.column }}</span>
                      <span v-if="editorLoadFailed">Syntax highlighting unavailable</span>
                      <span v-else-if="!editorReady">Plain text editing available</span>
                      <span>{{ mainLines.length }} lines</span>
                    </div>
                  </article>
                </a-col>

                <a-col :xxl="12" :xl="12" :lg="10" :md="24" :sm="24" :xs="24">
                  <a-row :gutter="[0, 16]" class="editor-right-stack">
                    <a-col :span="24">
                      <article class="panel-card editor-card editor-card-small">
                        <div class="panel-header">
                          <div class="panel-title-group">
                            <div class="panel-title-line">
                              <h3>Variable Assignments</h3>
                              <InfoCircleOutlined />
                            </div>
                          </div>
                        </div>
                        <div class="monaco-editor-shell monaco-editor-shell-compact">
                          <textarea v-if="!editorReady" v-model="form.script.variableAssignments" class="editor-input" aria-label="Variable Assignments" spellcheck="false" wrap="off" @input="handleBasicInput($event, variableCursor)" @keyup="updateBasicCursor($event, variableCursor)" @click="updateBasicCursor($event, variableCursor)" @blur="finishEditorUpgrade"></textarea>
                          <div v-show="editorReady" ref="variableEditorContainer" class="monaco-editor-host"></div>
                        </div>
                        <div class="panel-footer">
                          <span>Ln {{ variableCursor.line }}, Col {{ variableCursor.column }}</span>
                          <span>{{ variableLines.length }} lines</span>
                        </div>
                      </article>
                    </a-col>

                    <a-col :span="24">
                      <article class="panel-card editor-card editor-card-small">
                        <div class="panel-header">
                          <div class="panel-title-group">
                            <div class="panel-title-line">
                              <h3>Multivectors to be Visualized</h3>
                              <InfoCircleOutlined />
                            </div>
                          </div>
                        </div>
                        <div class="monaco-editor-shell monaco-editor-shell-compact">
                          <textarea v-if="!editorReady" v-model="form.script.multivectorsVisualized" class="editor-input" aria-label="Multivectors to be Visualized" spellcheck="false" wrap="off" @input="handleBasicInput($event, multivectorCursor)" @keyup="updateBasicCursor($event, multivectorCursor)" @click="updateBasicCursor($event, multivectorCursor)" @blur="finishEditorUpgrade"></textarea>
                          <div v-show="editorReady" ref="multivectorEditorContainer" class="monaco-editor-host"></div>
                        </div>
                        <div class="panel-footer">
                          <span>Ln {{ multivectorCursor.line }}, Col {{ multivectorCursor.column }}</span>
                          <span>{{ multivectorLines.length }} lines</span>
                        </div>
                      </article>
                    </a-col>
                  </a-row>
                </a-col>
              </a-row>
            </a-col>
          </a-row>

          <div class="editor-alert-row">
            <a-alert :message="statusMessage" :type="statusAlertType" show-icon />
          </div>

          <a-row :gutter="[16, 16]" class="result-row">
            <a-col class="result-col" :xxl="12" :xl="12" :lg="12" :md="24" :sm="24" :xs="24">
              <article class="panel-card result-card">
                <div class="panel-header result-header">
                  <div class="result-title-cluster">
                    <div class="panel-title-line">
                      <h3>Generated Code</h3>
                      <InfoCircleOutlined />
                    </div>
                    <span class="success-badge" :class="{ muted: runState.kind !== 'success' }">
                      {{ runState.kind === 'success' ? 'Success' : 'Waiting' }}
                    </span>
                  </div>
                  <div class="result-tools">
                    <button class="icon-button copy-code-button" type="button" title="Copy generated code to the clipboard" :disabled="!displayedCode" @click="copyText(displayedCode)">
                      <CopyOutlined /><span>Copy code</span>
                    </button>
                    <FileSaveButton label="generated code" compact :disabled="!result.optimizeResult || codeSaving || fileLoading" :busy="codeSaving" @save="saveCode()" />
                  </div>
                </div>
                <div class="code-surface result-surface">
                  <div class="line-gutter">
                    <div v-for="line in generatedLines.length" :key="`generated-${line}`">{{ line }}</div>
                  </div>
                  <pre class="code-block result-block"><code v-html="generatedCodeHtml"></code></pre>
                </div>
              </article>
            </a-col>

            <a-col class="result-col" :xxl="12" :xl="12" :lg="12" :md="24" :sm="24" :xs="24">
              <article class="panel-card preview-card">
                <div class="panel-header result-header">
                  <div class="panel-title-line">
                    <h3>Visualization Preview</h3>
                    <InfoCircleOutlined />
                  </div>
                  <div class="preview-tools">
                    <button class="icon-button" type="button" @click="previewZoomed = !previewZoomed">
                      <FullscreenOutlined />
                    </button>
                    <button class="icon-button" type="button" @click="runCompilation">
                      <ReloadOutlined />
                    </button>
                  </div>
                </div>
                <div class="preview-surface" :class="{ zoomed: previewZoomed }">
                  <iframe
                    v-if="displayedPreview"
                    class="preview-frame"
                    title="Visualization Preview"
                    :srcdoc="displayedPreview"
                  />
                  <div v-else class="preview-empty">
                    <div>No visualization output yet.</div>
                    <span>Run compilation in a visualization-capable mode to populate this area.</span>
                  </div>
                </div>
              </article>
            </a-col>
          </a-row>
        </section>
      </main>

      <main v-show="activeView !== 'online'" class="future-page">
        <section class="future-panel">
          <div class="future-heading">
            <div class="future-icon">
              <InfoCircleOutlined />
            </div>
            <div class="future-copy">
              <h1>{{ futurePage.title }}</h1>
              <p>{{ futurePage.description }}</p>
            </div>
          </div>
          <div class="future-detail">
            <h2>Planned capabilities</h2>
            <ul>
              <li v-for="item in futurePage.items" :key="item">{{ item }}</li>
            </ul>
          </div>
        </section>
      </main>
    </div>
  </div>
</template>

<script setup>
import { message } from "ant-design-vue";
import ganjaScriptUrl from "../../codegen-ganja/src/main/resources/de/gaalop/ganja/ganja.js?url";
import { functionNameFromFile, isValidFunctionName, parseScriptFile, serializeScriptFile } from "./scriptFile.js";
import WorkspaceHeader from "./components/WorkspaceHeader.vue";
import FileSaveButton from "./components/FileSaveButton.vue";
import FileOpenButton from "./components/FileOpenButton.vue";
import { canPickScriptFile, createTextFileSession, pickScriptFile, suggestedFileName } from "./fileAccess.js";
import { chooseSaveName, reportFileSave } from "./fileDialogs.js";
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from "vue";
import WorkspaceImport from "./components/WorkspaceImport.vue";
import {
  CaretRightFilled,
  CheckOutlined,
  CloseCircleOutlined,
  CopyOutlined,
  DoubleLeftOutlined,
  DownOutlined,
  FileTextOutlined,
  FullscreenOutlined,
  HistoryOutlined,
  InfoCircleOutlined,
  LoadingOutlined,
  QuestionCircleOutlined,
  ReloadOutlined,
  UserOutlined
} from "@ant-design/icons-vue";

const algebraOptions = [
  { value: "ALGEBRA_2D", label: "2D geometric algebra" },
  { value: "ALGEBRA_3D", label: "3D geometric algebra" },
  { value: "ALGEBRA_2D_PGA", label: "2D projective geometric algebra" },
  { value: "ALGEBRA_3D_PGA", label: "3D projective geometric algebra" },
  { value: "ALGEBRA_CRA", label: "Conformal restricted algebra" },
  { value: "ALGEBRA_STA", label: "Spacetime algebra" },
  { value: "ALGEBRA_CGA", label: "Conformal geometric algebra" },
  { value: "ALGEBRA_GAC", label: "Geometric algebra for conics" },
  { value: "ALGEBRA_DCGA", label: "Double conformal geometric algebra" },
  { value: "ALGEBRA_CCGA", label: "Conformal conic geometric algebra" }
];

const codegenOptions = [
  { value: "CLUCALC", label: "CLUCalc" },
  { value: "JULIA", label: "Julia" },
  { value: "CSHARP", label: "C#" },
  { value: "RUST", label: "Rust" },
  { value: "JAVA", label: "Java" },
  { value: "GAALET_OUTPUT", label: "Gaalet Output" },
  { value: "GAPP", label: "GAPP" },
  { value: "COMPRESSED", label: "Compressed" },
  { value: "GANJA", label: "Ganja" },
  { value: "GAPP_OPENCL", label: "GAPP OpenCL" },
  { value: "PYTHON", label: "Python" },
  { value: "MATLAB", label: "MATLAB" },
  { value: "DOT", label: "DOT" },
  { value: "MATHematica", label: "Mathematica" },
  { value: "CPP", label: "C++" },
  { value: "LATEX", label: "LaTeX" }
];

const optimizationOptions = [
  { value: "TBA", label: "Table-Based Approach" },
  { value: "CSE", label: "Table-Based + CSE" },
  { value: "MAXIMA", label: "Table-Based + Maxima" },
  { value: "CSE_MAXIMA", label: "Table-Based + CSE + Maxima" }
];

const outputModeOptions = [
  { value: "CODE_AND_VISUALIZATION", label: "Code and Visualization" },
  { value: "CODE_ONLY", label: "Code Only" },
  { value: "VISUALIZATION_ONLY", label: "Visualization Only" }
];

const codegenFileExtensions = {
  CLUCALC: "clu",
  JULIA: "jl",
  CSHARP: "cs",
  RUST: "rs",
  JAVA: "java",
  GAALET_OUTPUT: "cpp",
  GAPP: "gapp",
  COMPRESSED: "txt",
  GANJA: "js",
  GAPP_OPENCL: "cl",
  PYTHON: "py",
  MATLAB: "m",
  DOT: "dot",
  MATHematica: "wl",
  CPP: "cpp",
  LATEX: "tex"
};

const gaalopNamedColors = ["Black", "Blue", "Cyan", "Green", "Magenta", "Orange", "Red", "White", "Yellow"];
const gaalopBasisIdentifiers = ["e0", "e1", "e2", "e3", "einf"];
const gaalopBuiltinCalls = ["createPoint", "Color", "Normalize", "abs", "cos", "sin", "sqrt"];
const gaalopReservedIdentifiers = new Set([
  ...gaalopBuiltinCalls,
  ...gaalopNamedColors,
  ...gaalopBasisIdentifiers,
  "TIME",
  "_BGColor",
  "_P"
]);
const gaalopOperatorHints = [
  { label: "^ outer product", insertText: "${1:left} ^ ${2:right}", detail: "Outer product / wedge product.", type: "operator", trigger: "^" },
  { label: ". inner product", insertText: "${1:left} . ${2:right}", detail: "Inner product / dot product.", type: "operator", trigger: "." },
  { label: "* geometric product", insertText: "${1:left} * ${2:right}", detail: "Geometric product / multiplication.", type: "operator", trigger: "*" },
  { label: "/ divide", insertText: "${1:left} / ${2:right}", detail: "Division operator.", type: "operator", trigger: "/" },
  { label: "~ reverse", insertText: "~${1:value}", detail: "Reverse operator.", type: "operator", trigger: "~" },
  { label: "* dual", insertText: "*${1:value}", detail: "Unary dual operator.", type: "operator", trigger: "*" }
];
const gaalopBasisHints = gaalopBasisIdentifiers.map((basis) => ({
  label: basis,
  insertText: basis,
  detail: "CGA basis identifier."
}));

const GAALOP_MAIN_LANGUAGE = "gaalopscript-main";
const GAALOP_VARIABLE_LANGUAGE = "gaalopscript-variable";
const GAALOP_VISUALIZATION_LANGUAGE = "gaalopscript-visualization";
const gaalopLanguageIds = [GAALOP_MAIN_LANGUAGE, GAALOP_VARIABLE_LANGUAGE, GAALOP_VISUALIZATION_LANGUAGE];

const mainScriptHints = [
  { label: "createPoint", insertText: "createPoint(${1:x}, ${2:y}, ${3:z})", detail: "Example macro call from current GAALOPScript rules." },
  { label: "Normalize", insertText: "Normalize(${1:value})", detail: "Macro/function call pattern used by existing GAALOPScript examples." },
  { label: "abs", insertText: "abs(${1:value})", detail: "Used in normalize-style expressions and macro bodies." },
  { label: "cos", insertText: "cos(${1:value})", detail: "Function / macro call supported by expression grammar." },
  { label: "sin", insertText: "sin(${1:value})", detail: "Function / macro call supported by expression grammar." },
  { label: "sqrt", insertText: "sqrt(${1:value})", detail: "Square-root function used in GAALOPScript expressions." },
  { label: "_P", insertText: "_P(${1:index})", detail: "Macro parameter reference." },
  { label: "?output", insertText: "?${1:result} = ${2:expression};", detail: "Output assignment." },
  { label: "!evaluate", insertText: "!${1:tmp} = ${2:expression};", detail: "Only-evaluate assignment." },
  { label: "#pragma in2out", insertText: "#pragma in2out ${1:input1},${2:input2} -> ${3:output};", detail: "Input/output signature pragma." },
  { label: "#pragma range", insertText: "#pragma range ${1:0} <= ${2:t} <= ${3:1}", detail: "Input variable range pragma." },
  { label: "#pragma onlyEvaluate", insertText: "#pragma onlyEvaluate ${1:a} ${2:b}", detail: "Mark variables as only-evaluate." },
  { label: "#pragma output", insertText: "#pragma output ${1:p} ${2:e1} ${3:e2}", detail: "Output blade selection pragma." },
  { label: "#pragma insert", insertText: "#pragma insert ${1:// generated helper}", detail: "Insert raw text for downstream codegen." },
  { label: "#pragma return", insertText: "#pragma return ${1:p5},${2:p6} typed ${3:Vector2} as ${4:Vector2(x, y)}", detail: "Return object pragma." },
  { label: "#pragma normalize", insertText: "#pragma normalize", detail: "Enable normalized output rewriting." },
  { label: "macro template", insertText: "${1:MacroName} = {\\n    ${2:tmp} = _P(1);\\n    ${3:_P(1)}\\n}", detail: "Global-scope macro definition template." },
  ...gaalopBasisHints,
  ...gaalopOperatorHints,
  { label: "TIME", insertText: "TIME", detail: "Runtime animation parameter used in existing scripts." }
];

const variableAssignmentHints = [
  { label: "assignment", insertText: "${1:name} = ${2:value}", detail: "Variable assignment for runtime/sample values." },
  { label: "TIME", insertText: "TIME", detail: "Runtime animation parameter used in existing scripts." },
  { label: "Pi", insertText: "Pi", detail: "Common constant used by GAALOPScript examples." },
  { label: "abs", insertText: "abs(${1:value})", detail: "Math expression helper." },
  { label: "cos", insertText: "cos(${1:value})", detail: "Math expression helper." },
  { label: "sin", insertText: "sin(${1:value})", detail: "Math expression helper." },
  { label: "sqrt", insertText: "sqrt(${1:value})", detail: "Math expression helper." },
  ...gaalopOperatorHints
];

const visualizationHints = [
  { label: ":visualize", insertText: ":${1:variable};", detail: "Visualize a variable from Code to Optimize." },
  { label: ":assign visual", insertText: ":${1:name} = ${2:expression};", detail: "Define a visualization helper expression." },
  { label: "Color", insertText: "Color(${1:r}, ${2:g}, ${3:b})", detail: "Foreground or background color helper." },
  { label: "_BGColor", insertText: "_BGColor = Color(${1:r}, ${2:g}, ${3:b});", detail: "Background color assignment." },
  { label: "#pragma segments", insertText: "#pragma segments ${1:p1} ${2:p2}, ${3:p3} ${4:p4}", detail: "Visualization segment pragma." },
  { label: "#pragma triangles", insertText: "#pragma triangles ${1:p1} ${2:p2} ${3:p3}", detail: "Visualization triangle pragma." },
  ...gaalopNamedColors.map((color) => ({
    label: `:${color}`,
    insertText: `:${color};`,
    detail: "Named visualization color."
  })),
  ...gaalopOperatorHints
];

const form = reactive({
  algebraPlugins: "ALGEBRA_CGA",
  codegenPlugins: "JAVA",
  optimizationPreset: "TBA",
  outputMode: "CODE_AND_VISUALIZATION",
  functionName: "threespheres",
  script: {
    optimizeCode: `//creating the CGA points;
?x1=createPoint(a1,a2,a3); 
x2=createPoint(b1,b2,b3);
x3=createPoint(c1,c2,c3);

// creating the spheres;

?S1=x1-0.5*(d14*d14)*einf;
?S2=x2-0.5*(d24*d24)*einf;
?S3=x3-0.5*(d34*d34)*einf;

// The PointPair in the intersection;

?PP4=S1^S2^S3;
?DualPP4=*PP4;

// Extraction of the two points;

?x4a=-(-sqrt(DualPP4.DualPP4)+DualPP4)/(einf.DualPP4);
?x4b=-(sqrt(DualPP4.DualPP4)+DualPP4)/(einf.DualPP4);`,
    variableAssignments: `a1=0; a2=0; a3=0;
b1=0; b2=0.4; b3=0;
c1=0; c2=0.45; c3=0.2;
d14=0.5; d24=0.4; d34=0.3;`,
    multivectorsVisualized: `:Blue;
:S1;
:Red;
:S2;
:Green;
:S3;`
  }
});

const running = ref(false);
const dirty = ref(false);
const previewZoomed = ref(false);
const activeView = ref("online");
const sidebarCollapsed = ref(false);
const pageRoot = ref(null);
const topbarRef = ref(null);
const pageBodyRef = ref(null);
const toolbarPanelRef = ref(null);
const mainEditorContainer = ref(null);
const variableEditorContainer = ref(null);
const multivectorEditorContainer = ref(null);
const result = reactive({
  optimizeResult: "",
  visualizationCode: "",
  lastSuccessAt: null,
  codeFilename: "",
  codeBinding: ""
});

const runState = reactive({
  kind: "idle",
  message: ""
});
const mainCursor = reactive({ line: 1, column: 1 });
const variableCursor = reactive({ line: 1, column: 1 });
const multivectorCursor = reactive({ line: 1, column: 1 });
let mainEditor = null;
let variableEditor = null;
let multivectorEditor = null;
let completionProviders = [];
let layoutRaf = 0;
let monaco = null;
let monacoSetupPromise = null;
const editorReady = ref(false);
const editorLoadFailed = ref(false);
let disposed = false;

const futurePages = {
  home: {
    title: "Home",
    description: "Use Online Editing to write and run scripts while we prepare the GAALOP Online overview.",
    items: [
      "Browse geometric algebra templates and examples",
      "Check service status and recent updates",
      "Get started with Online Editing"
    ]
  },
  agent: {
    title: "GA-CodeAgent",
    description: "GA-CodeAgent will help you write, understand and optimize GAALOPScript and generated code.",
    items: [
      "Draft GAALOPScript from a description",
      "Explore variables, macros and the geometry behind your script",
      "Find compiler errors and get optimization suggestions"
    ]
  },
  history: {
    title: "History",
    description: "History will let you revisit compilation settings and reuse previous results.",
    items: [
      "Review past compilation requests and results",
      "Restore a script and its plugin settings",
      "Compare optimization strategies and target languages"
    ]
  },
  help: {
    title: "Help",
    description: "The help center will cover GAALOPScript syntax, plugin settings and common questions.",
    items: [
      "Look up GAALOPScript syntax and pragmas",
      "Learn how Algebra Type, Code Generation and Optimization affect the output",
      "Troubleshoot compilation and visualization issues"
    ]
  }
};

const functionNameValid = computed(() => isValidFunctionName(form.functionName));


const statusAlertType = computed(() => {
  if (running.value) {
    return "info";
  }
  if (runState.kind === "success") {
    return "success";
  }
  if (runState.kind === "error") {
    return "error";
  }
  return "info";
});

const statusMessage = computed(() => {
  if (running.value) {
    return "Compilation in progress. The system is processing your current script.";
  }
  if (runState.kind === "success") {
    return "Compilation completed successfully. Generated code and visualization output are ready.";
  }
  if (runState.kind === "error") {
    return runState.message || "Compilation failed.";
  }
  return "System status: ready to compile. Configure options and click Run to start.";
});
const futurePage = computed(() => futurePages[activeView.value] || {
  title: "Future Feature",
  description: "This feature is not available yet.",
  items: ["This module is reserved for future expansion."]
});

const lastRunText = computed(() => {
  if (runState.kind === "error") {
    return "Last run failed";
  }
  if (!result.lastSuccessAt) {
    return "Ready to compile";
  }
  return `Last run: ${formatRelative(result.lastSuccessAt)}`;
});

const mainLines = computed(() => form.script.optimizeCode.split("\n"));
const variableLines = computed(() => form.script.variableAssignments.split("\n"));
const multivectorLines = computed(() => form.script.multivectorsVisualized.split("\n"));
const displayedCode = computed(() => result.optimizeResult || "// No generated code returned.");
const generatedLines = computed(() => displayedCode.value.split("\n"));
const displayedPreview = computed(() => buildVisualizationDocument(result.visualizationCode));
const generatedCodeHtml = computed(() => highlight(displayedCode.value));

function markDirty() {
  dirty.value = true;
}

function updateBasicCursor(event, cursor) {
  const beforeCursor = event.target.value.slice(0, event.target.selectionStart);
  const lines = beforeCursor.split("\n");
  cursor.line = lines.length;
  cursor.column = lines[lines.length - 1].length + 1;
}

function handleBasicInput(event, cursor) {
  markDirty();
  updateBasicCursor(event, cursor);
}

function finishEditorUpgrade() {
  // Wait until the next field has focus; never replace an editor mid-keystroke
  // or during IME composition. The latest form values are used on activation.
  queueMicrotask(() => {
    if (monaco && !editorReady.value && !disposed) {
      void setupMonaco();
    }
  });
}

function navigateFromHeader(view) {
  if (view === 'online') showOnlineEditing();
  else showFuturePage(view);
}

function showOnlineEditing() {
  activeView.value = "online";
  updateLayoutMetrics();
}

function showFuturePage(view) {
  activeView.value = view;
}

function toggleSidebar() {
  sidebarCollapsed.value = !sidebarCollapsed.value;
  updateLayoutMetrics();
}

const optimizeScriptSymbols = computed(() => extractScriptSymbols(form.script.optimizeCode));
const optimizeScriptMacros = computed(() => extractScriptMacros(form.script.optimizeCode));
const pageBaseUrl = new URL("./", window.location.href);
const apiBaseUrl = import.meta.env.VITE_API_BASE_URL;
const compileUrl = apiBaseUrl
  ? `${apiBaseUrl.replace(/\/+$/, "")}/api/v1/compile`
  : new URL("api/v1/compile", pageBaseUrl).href;

function buildRequestBody() {
  return {
    algebraPlugins: form.algebraPlugins,
    codegenPlugins: form.codegenPlugins,
    outputMode: form.outputMode,
    visualizationEnabled: form.outputMode !== "CODE_ONLY" || form.codegenPlugins === "GANJA",
    optimization: buildOptimizationFlags(form.optimizationPreset),
    script: {
      functionName: form.functionName.trim(),
      optimizeCode: form.script.optimizeCode,
      variableAssignments: form.script.variableAssignments,
      multivectorsVisualized: form.script.multivectorsVisualized
    }
  };
}

const scriptFileInput = ref(null);
const fileLoading = ref(false), scriptSaving = ref(false), codeSaving = ref(false);
const scriptFile = createTextFileSession({ pickerId: "gaalop-script", description: "GAALOPScript", chooseName: chooseSaveName });
const codeFile = createTextFileSession({ pickerId: "gaalop-output", description: "Generated code", chooseName: chooseSaveName });
async function applyScriptFile(file, handle, algebra) {
  if (file.size > 1024 * 1024) throw new Error("Choose a script file no larger than 1 MiB.");
  const script = parseScriptFile(await file.text());
  if (running.value || form.algebraPlugins !== algebra) throw new Error("The workspace changed. Open the script again.");
  // This import is part of the ongoing file operation, not a concurrent Hub import.
  applyWorkspace({ algebraPlugins: algebra, script });
  scriptFile.attach(handle, file.name, algebra);
  form.functionName = functionNameFromFile(file.name);
  if (!functionNameValid.value) message.warning("Script opened. The file name is not a valid function name; correct Function Name before running.");
}
async function openScript() {
  if (running.value || fileLoading.value || codeSaving.value) return;
  // Keep the ordinary input picker directly in the user's click gesture.
  if (!canPickScriptFile()) { scriptFileInput.value.click(); return; }
  fileLoading.value = true;
  const algebra = form.algebraPlugins;
  try {
    const selected = await pickScriptFile();
    if (selected.kind === "fallback") scriptFileInput.value.click();
    if (selected.kind === "opened") await applyScriptFile(selected.file, selected.handle, algebra);
  } catch (error) { message.error(error.message); }
  finally { fileLoading.value = false; }
}
async function uploadScript(event) {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file || running.value || fileLoading.value) return;
  fileLoading.value = true;
  try { await applyScriptFile(file, null, form.algebraPlugins); }
  catch (error) { message.error(error.message); }
  finally { fileLoading.value = false; }
}
async function saveScript(saveAs = false, downloadOnly = false) {
  if (running.value || fileLoading.value || codeSaving.value) return;
  fileLoading.value = true; scriptSaving.value = true;
  try {
    reportFileSave(await scriptFile.save({ text: serializeScriptFile(form.script), name: suggestedFileName(form.functionName, "gs"), binding: form.algebraPlugins, saveAs, downloadOnly }));
  } catch (error) { message.error(error.message); }
  finally { fileLoading.value = false; scriptSaving.value = false; }
}

function importWorkspace(entry) {
  if (running.value || fileLoading.value || codeSaving.value) return;
  applyWorkspace(entry);
}
function applyWorkspace(entry) {
  scriptFile.reset();
  codeFile.reset();
  form.algebraPlugins = entry.algebraPlugins;
  Object.assign(form.script, entry.script);
  mainEditor?.setValue(entry.script.optimizeCode);
  variableEditor?.setValue(entry.script.variableAssignments);
  multivectorEditor?.setValue(entry.script.multivectorsVisualized);
  result.optimizeResult = "";
  result.visualizationCode = "";
  result.lastSuccessAt = null;
  result.codeFilename = "";
  result.codeBinding = "";
  runState.kind = "idle";
  runState.message = "";
  dirty.value = true;
  showOnlineEditing();
}

function buildOptimizationFlags(preset) {
  return {
    cse: preset === "CSE" || preset === "CSE_MAXIMA",
    maxima: preset === "MAXIMA" || preset === "CSE_MAXIMA"
  };
}

async function runCompilation() {
  if (!functionNameValid.value || running.value || fileLoading.value || codeSaving.value) {
    runState.kind = "error";
    runState.message = "Function name is invalid.";
    return;
  }

  running.value = true;
  runState.kind = "idle";
  runState.message = "";

  try {
    const submitted = buildRequestBody();
    const response = await fetch(compileUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(submitted)
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.statusCode !== "200") {
      throw new Error(payload.message || `Compile request failed with status ${response.status}.`);
    }

    result.optimizeResult = payload.optimizeResult || "";
    result.codeFilename = suggestedFileName(submitted.script.functionName, codegenFileExtensions[submitted.codegenPlugins] || "txt");
    result.codeBinding = `${submitted.algebraPlugins}:${result.codeFilename}`;
    result.visualizationCode = payload.visualizationCode || "";
    result.lastSuccessAt = Date.now();
    dirty.value = false;
    runState.kind = "success";
  } catch (error) {
    runState.kind = "error";
    runState.message = error.message || "Compilation failed.";
  } finally {
    running.value = false;
  }
}

function highlight(value) {
  return escapeHtml(value)
    .replace(/createPoint/g, '<span class="token-function">createPoint</span>')
    .replace(/\b(public|static|void|float)\b/g, '<span class="token-keyword">$1</span>');
}

function escapeHtml(value) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function buildVisualizationDocument(coreScript) {
  if (!coreScript || !coreScript.trim()) {
    return "";
  }

  if (/^\s*<!doctype html|^\s*<html/i.test(coreScript)) {
    return coreScript;
  }

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <script src="${ganjaScriptUrl}"><\/script>
    <style>
      :root {
        color-scheme: light;
        --panel-bg: #ffffff;
        --panel-border: #dbe7ff;
        --axis: #10264d;
        --muted: #6b7da5;
      }

      * {
        box-sizing: border-box;
      }

      html,
      body {
        width: 100%;
        height: 100%;
        margin: 0;
        overflow: hidden;
        background:
          radial-gradient(circle at 18% 16%, rgba(54, 104, 255, 0.10), transparent 34%),
          linear-gradient(135deg, #f8fbff 0%, #ffffff 48%, #eef6ff 100%);
        color: var(--axis);
        font-family: "Segoe UI", "Helvetica Neue", Arial, sans-serif;
      }

      body {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 12px;
      }

      .gaalop-preview-shell {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(180px, 260px);
        gap: 12px;
        width: 100%;
        height: 100%;
        min-height: 0;
      }

      .preview-stage,
      #sliderpanel {
        min-height: 0;
        border: 1px solid var(--panel-border);
        border-radius: 14px;
        background: rgba(255, 255, 255, 0.86);
        box-shadow: 0 18px 40px rgba(27, 69, 156, 0.08);
      }

      .preview-stage {
        position: relative;
        overflow: hidden;
      }

      #ganjacanvas {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: stretch;
        justify-content: stretch;
      }

      #ganjacanvas canvas,
      #ganjacanvas > * {
        width: 100% !important;
        height: 100% !important;
        max-width: none !important;
        max-height: none !important;
      }

      #sliderpanel {
        display: flex;
        flex-direction: column;
        gap: 8px;
        overflow: auto;
        padding: 12px;
      }

      #sliderpanel:empty {
        display: none;
      }

      .gaalop-preview-shell:has(#sliderpanel:empty) {
        grid-template-columns: minmax(0, 1fr);
        grid-template-rows: minmax(0, 1fr);
      }

      .slideritem {
        display: grid;
        grid-template-columns: auto minmax(90px, 1fr) auto auto;
        align-items: center;
        gap: 8px;
        color: var(--muted);
        font-size: 12px;
      }

      input[type="range"] {
        accent-color: #2458ff;
      }

      @media (max-width: 760px) {
        .gaalop-preview-shell {
          grid-template-columns: minmax(0, 1fr);
          grid-template-rows: minmax(0, 1fr) auto;
        }
      }
    </style>
  </head>
  <body>
    <div class="gaalop-preview-shell">
      <div class="preview-stage">
        <div id="ganjacanvas"></div>
      </div>
      <div id="sliderpanel"></div>
    </div>
    <script>
${coreScript}
    <\/script>
  </body>
</html>`;
}

async function copyText(text) {
  if (!text) {
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    return;
  }
}

async function saveCode(saveAs = false, downloadOnly = false) {
  if (!result.optimizeResult || codeSaving.value || fileLoading.value) return;
  codeSaving.value = true;
  try {
    reportFileSave(await codeFile.save({ text: result.optimizeResult, name: result.codeFilename, binding: result.codeBinding, saveAs, downloadOnly }));
  } catch (error) { message.error(error.message); }
  finally { codeSaving.value = false; }
}

function formatRelative(timestamp) {
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
  if (minutes < 1) {
    return "just now";
  }
  if (minutes === 1) {
    return "1 minute ago";
  }
  return `${minutes} minutes ago`;
}

onMounted(() => {
  updateLayoutMetrics();
  window.addEventListener("resize", handleWindowResize);
  void setupMonaco();
});

onBeforeUnmount(() => {
  disposed = true;
  window.removeEventListener("resize", handleWindowResize);
  cancelAnimationFrame(layoutRaf);
  completionProviders.forEach((provider) => provider?.dispose?.());
  mainEditor?.dispose?.();
  variableEditor?.dispose?.();
  multivectorEditor?.dispose?.();
});

function handleWindowResize() {
  updateLayoutMetrics();
}

function updateLayoutMetrics() {
  cancelAnimationFrame(layoutRaf);
  layoutRaf = requestAnimationFrame(() => {
    if (!pageRoot.value || !pageBodyRef.value) {
      return;
    }

    const topbarHeight = topbarRef.value?.$el?.offsetHeight ?? 0;
    const toolbarHeight = toolbarPanelRef.value?.offsetHeight ?? 0;
    const pageBodyStyles = window.getComputedStyle(pageBodyRef.value);
    const padTop = Number.parseFloat(pageBodyStyles.paddingTop) || 0;
    const padBottom = Number.parseFloat(pageBodyStyles.paddingBottom) || 0;
    const pageRootStyles = window.getComputedStyle(pageRoot.value);
    const workspaceGap = Number.parseFloat(pageRootStyles.getPropertyValue("--workspace-gap")) || 10;
    const availableHeight = window.innerHeight - topbarHeight - padTop - padBottom - toolbarHeight - workspaceGap;

    pageRoot.value.style.setProperty("--editor-grid-height", `${Math.max(420, availableHeight)}px`);
    mainEditor?.layout();
    variableEditor?.layout();
    multivectorEditor?.layout();
  });
}

async function setupMonaco() {
  if (editorReady.value || disposed) {
    return;
  }
  if (monacoSetupPromise) {
    return monacoSetupPromise;
  }

  editorLoadFailed.value = false;
  monacoSetupPromise = setupMonacoEditor()
    .catch((error) => {
      editorLoadFailed.value = true;
      console.warn("Syntax highlighting could not load; plain text editing remains available.", error);
    })
    .finally(() => {
      monacoSetupPromise = null;
    });
  return monacoSetupPromise;
}

async function setupMonacoEditor() {
  if (!mainEditorContainer.value || !variableEditorContainer.value || !multivectorEditorContainer.value) {
    return;
  }

  monaco = monaco || await import("monaco-editor/esm/vs/editor/editor.api");
  if (disposed || document.activeElement?.classList.contains("editor-input")) {
    return;
  }

  for (const languageId of gaalopLanguageIds) {
    if (!monaco.languages.getLanguages().some((item) => item.id === languageId)) {
      monaco.languages.register({ id: languageId });
    }

    monaco.languages.setMonarchTokensProvider(languageId, {
      tokenizer: {
        root: [
          [/\/\/#pragma.*$/, "predefined"],
          [/\/\/.*$/, "comment"],
          [/\/\*/, "comment", "@comment"],
          [/#pragma\b/, "predefined"],
          [/\b\d+(\.\d+)?([eE][+-]?\d+)?[fFdD]?\b/, "number"],
          [/\b(TIME|_BGColor)\b/, "keyword"],
          [/\b(_P)\b/, "type.identifier"],
          [new RegExp(`\\b(${gaalopBuiltinCalls.join("|")})\\b`), "function"],
          [/\b[A-Za-z_$][A-Za-z0-9_$-]*(?=\s*\()/, "function"],
          [new RegExp(`:(Color|${gaalopNamedColors.join("|")})\\b`), "keyword"],
          [/[?:!~^*./+\-=]/, "operator"]
        ],
        comment: [
          [/[^\/*]+/, "comment"],
          [/\*\//, "comment", "@pop"],
          [/[\/*]/, "comment"]
        ]
      }
    });
  }

  monaco.editor.defineTheme("gaalop-light", {
    base: "vs",
    inherit: true,
    rules: [
      { token: "comment", foreground: "7f8cab" },
      { token: "number", foreground: "9a5b00" },
      { token: "keyword", foreground: "2455ff", fontStyle: "bold" },
      { token: "function", foreground: "2455ff", fontStyle: "bold" },
      { token: "predefined", foreground: "7c3aed", fontStyle: "bold" },
      { token: "type.identifier", foreground: "0f766e", fontStyle: "bold" },
      { token: "operator", foreground: "445473", fontStyle: "bold" }
    ],
    colors: {
      "editor.background": "#ffffff",
      "editorLineNumber.foreground": "#637392",
      "editorLineNumber.activeForeground": "#2455ff",
      "editor.selectionBackground": "#dbe8ff",
      "editor.inactiveSelectionBackground": "#edf3ff"
    }
  });

  completionProviders.forEach((provider) => provider?.dispose?.());
  completionProviders = [
    registerGaalopCompletionProvider(GAALOP_MAIN_LANGUAGE, () => buildCompletionSuggestions(mainScriptHints, buildSymbolHints("main"))),
    registerGaalopCompletionProvider(GAALOP_VARIABLE_LANGUAGE, () => buildCompletionSuggestions(variableAssignmentHints, buildSymbolHints("variable"), "Identifier referenced in Code to Optimize.")),
    registerGaalopCompletionProvider(GAALOP_VISUALIZATION_LANGUAGE, () => buildCompletionSuggestions(visualizationHints, buildSymbolHints("visualization"), "Identifier referenced in Code to Optimize."))
  ];

  mainEditor = createEditor(mainEditorContainer.value, form.script.optimizeCode, GAALOP_MAIN_LANGUAGE);
  variableEditor = createEditor(variableEditorContainer.value, form.script.variableAssignments, GAALOP_VARIABLE_LANGUAGE, { lineNumbersMinChars: 2 });
  multivectorEditor = createEditor(multivectorEditorContainer.value, form.script.multivectorsVisualized, GAALOP_VISUALIZATION_LANGUAGE, { lineNumbersMinChars: 2 });
  mainEditor.setPosition({ lineNumber: mainCursor.line, column: mainCursor.column });
  variableEditor.setPosition({ lineNumber: variableCursor.line, column: variableCursor.column });
  multivectorEditor.setPosition({ lineNumber: multivectorCursor.line, column: multivectorCursor.column });

  mainEditor.onDidChangeModelContent(() => {
    form.script.optimizeCode = mainEditor.getValue();
    dirty.value = true;
  });

  mainEditor.onDidChangeCursorPosition((event) => {
    mainCursor.line = event.position.lineNumber;
    mainCursor.column = event.position.column;
  });

  const initial = mainEditor.getPosition();
  if (initial) {
    mainCursor.line = initial.lineNumber;
    mainCursor.column = initial.column;
  }

  variableEditor.onDidChangeModelContent(() => {
    form.script.variableAssignments = variableEditor.getValue();
    dirty.value = true;
  });

  variableEditor.onDidChangeCursorPosition((event) => {
    variableCursor.line = event.position.lineNumber;
    variableCursor.column = event.position.column;
  });

  const variableInitial = variableEditor.getPosition();
  if (variableInitial) {
    variableCursor.line = variableInitial.lineNumber;
    variableCursor.column = variableInitial.column;
  }

  multivectorEditor.onDidChangeModelContent(() => {
    form.script.multivectorsVisualized = multivectorEditor.getValue();
    dirty.value = true;
  });

  multivectorEditor.onDidChangeCursorPosition((event) => {
    multivectorCursor.line = event.position.lineNumber;
    multivectorCursor.column = event.position.column;
  });

  const multivectorInitial = multivectorEditor.getPosition();
  if (multivectorInitial) {
    multivectorCursor.line = multivectorInitial.lineNumber;
    multivectorCursor.column = multivectorInitial.column;
  }

  editorReady.value = true;
  await nextTick();
  updateLayoutMetrics();
}

function registerGaalopCompletionProvider(languageId, buildHints) {
  return monaco.languages.registerCompletionItemProvider(languageId, {
    triggerCharacters: ["#", ":", "_", "?", "!", "^", ".", "*", "/", "~", "+", "-", "c", "a", "s", "T", "P", "p"],
    provideCompletionItems(model, position) {
      const word = model.getWordUntilPosition(position);
      const linePrefix = model.getValueInRange({
        startLineNumber: position.lineNumber,
        startColumn: Math.max(1, position.column - 1),
        endLineNumber: position.lineNumber,
        endColumn: position.column
      });
      const baseRange = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endColumn: word.endColumn
      };

      const suggestions = buildHints().map((item, index) => ({
        label: item.label,
        kind: getCompletionKind(item),
        detail: item.detail,
        insertText: item.insertText || item.label,
        insertTextRules: (item.insertText || item.label).includes("${")
          ? monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet
          : undefined,
        range: getCompletionRange(item, baseRange, linePrefix),
        sortText: `${item.sortGroup ?? "1"}-${String(index).padStart(3, "0")}-${item.label}`
      }));

      return { suggestions };
    }
  });
}

function getCompletionRange(item, baseRange, linePrefix) {
  const insertText = item.insertText || item.label;
  const shouldReplaceTrigger =
    (linePrefix === ":" && insertText.startsWith(":")) ||
    (linePrefix === "#" && insertText.startsWith("#")) ||
    (linePrefix === "?" && insertText.startsWith("?")) ||
    (linePrefix === "!" && insertText.startsWith("!")) ||
    (item.type === "operator" && item.trigger === linePrefix);

  if (!shouldReplaceTrigger) {
    return baseRange;
  }

  return {
    ...baseRange,
    startColumn: Math.max(1, baseRange.startColumn - 1)
  };
}

function buildCompletionSuggestions(baseHints, symbolHints = []) {
  return [
    ...baseHints.map((hint) => ({ ...hint, sortGroup: "0" })),
    ...symbolHints.map((hint) => ({ ...hint, sortGroup: "1" }))
  ];
}

function buildSymbolHints(context) {
  const macroSymbols = optimizeScriptMacros.value.map((name) => ({
    label: name,
    insertText: context === "main" ? `${name}(\${1:value})` : name,
    detail: "Macro defined in Code to Optimize.",
    type: "macro"
  }));
  const baseSymbols = optimizeScriptSymbols.value
    .filter((name) => !optimizeScriptMacros.value.includes(name))
    .map((name) => ({
    label: name,
    insertText: name,
    detail: "Identifier referenced in Code to Optimize.",
    type: "variable"
  }));

  if (context !== "visualization") {
    return [...macroSymbols, ...baseSymbols];
  }

  return [
    ...macroSymbols,
    ...baseSymbols,
    ...optimizeScriptSymbols.value.map((name) => ({
      label: `:${name};`,
      insertText: `:${name};`,
      detail: "Visualize this Code to Optimize identifier.",
      type: "color"
    }))
  ];
}

function getCompletionKind(item) {
  if (item.type === "variable") {
    return monaco.languages.CompletionItemKind.Variable;
  }

  if (item.type === "macro") {
    return monaco.languages.CompletionItemKind.Function;
  }

  if (item.label.startsWith("#pragma")) {
    return monaco.languages.CompletionItemKind.Keyword;
  }

  if (item.label.startsWith(":")) {
    return monaco.languages.CompletionItemKind.Color;
  }

  if (item.label === "macro template" || (item.insertText || "").includes("${")) {
    return monaco.languages.CompletionItemKind.Snippet;
  }

  if (item.type === "operator") {
    return monaco.languages.CompletionItemKind.Operator;
  }

  return monaco.languages.CompletionItemKind.Function;
}

function createEditor(container, value, language, extraOptions = {}) {
  return monaco.editor.create(container, {
    value,
    language,
    theme: "gaalop-light",
    automaticLayout: true,
    minimap: { enabled: false },
    scrollBeyondLastLine: false,
    wordWrap: "off",
    lineNumbers: "on",
    lineNumbersMinChars: 3,
    roundedSelection: false,
    glyphMargin: false,
    folding: false,
    fontSize: 11,
    lineHeight: 18,
    fontFamily: "Consolas, 'Cascadia Mono', monospace",
    overviewRulerBorder: false,
    hideCursorInOverviewRuler: true,
    scrollbar: {
      verticalScrollbarSize: 8,
      horizontalScrollbarSize: 8
    },
    ...extraOptions
  });
}

function extractScriptSymbols(script) {
  const names = new Set();
  const stripped = script
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/\/\/#pragma.*$/gm, " ")
    .replace(/#pragma.*$/gm, " ")
    .replace(/\/\/.*$/gm, " ");

  for (const match of stripped.matchAll(/\b(::)?([A-Za-z_$][A-Za-z0-9_$-]*)\b/g)) {
    const name = match[2];
    const full = match[0];
    const nextChar = stripped[match.index + full.length] || "";

    if (gaalopReservedIdentifiers.has(name)) {
      continue;
    }

    if (/^\d/.test(name)) {
      continue;
    }

    if (nextChar === "(") {
      continue;
    }

    names.add(name);
  }

  return [...names].sort((left, right) => left.localeCompare(right));
}

function extractScriptMacros(script) {
  const names = new Set();
  const stripped = script
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/\/\/.*$/gm, " ");

  for (const match of stripped.matchAll(/^\s*([A-Za-z_$][A-Za-z0-9_$-]*)\s*=\s*\{/gm)) {
    const name = match[1];
    if (!gaalopReservedIdentifiers.has(name)) {
      names.add(name);
    }
  }

  return [...names].sort((left, right) => left.localeCompare(right));
}
</script>

<style scoped>
.copy-code-button { width: auto; padding: 0 8px; gap: 5px; font-size: 12px; white-space: nowrap; }
.copy-code-button:disabled { opacity: .5; cursor: not-allowed; }
.script-file-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
.script-file-button { display: inline-flex; align-items: center; justify-content: center; gap: 4px; padding: 5px 7px; border: 1px solid #d9e2f2; border-radius: 5px; background: #fff; color: #425675; font-family: inherit; font-size: 12px; line-height: 16px; cursor: pointer; white-space: nowrap; }
.script-file-button:hover { color: #2455ff; border-color: #8caaff; background: #f5f8ff; }
.script-file-button:focus-visible { outline: 2px solid #2455ff; outline-offset: 2px; }
.script-file-button:disabled { opacity: .5; cursor: not-allowed; }
</style>

<style scoped>
.toolbar-layout { display: flex; align-items: flex-end; gap: 22px; }
.toolbar-actions { flex: 0 0 auto; padding-bottom: 1px; }
.run-stack { flex-direction: row; align-items: center; gap: 10px; }
.run-stack .run-button { width: 86px; height: 34px; font-size: 14px; gap: 6px; box-shadow: none; }
.script-file-actions { margin-top: 0; flex-wrap: nowrap; }
.script-file-button { height: 34px; padding: 0 9px; font-size: 12px; }
.toolbar-settings { flex: 1; min-width: 0; }
.toolbar-fields { display: grid; grid-template-columns: 1.35fr 1fr 1.1fr 1.25fr 1fr; gap: 14px; }
.toolbar-field { min-width: 0; }
@media (max-width: 1250px) { .toolbar-layout { flex-wrap: wrap; gap: 12px; } .toolbar-settings { flex-basis: 100%; } }
@media (max-width: 760px) { .toolbar-fields { grid-template-columns: repeat(2,minmax(0,1fr)); } }
</style>
