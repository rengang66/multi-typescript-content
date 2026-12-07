import { createApp } from 'vue';
import { createPinia } from 'pinia';
import Antd from 'ant-design-vue';
import App from './App.vue';
import router from './router';
import { setupPermissionDirective } from './directives/perm';
import '@wangeditor/editor/dist/css/style.css';
import 'ant-design-vue/dist/reset.css';
import './styles/index.css';

/** 应用入口：注册 Pinia、路由、Ant Design Vue 与权限指令 */
const app = createApp(App);
app.use(createPinia());
app.use(router);
app.use(Antd);
setupPermissionDirective(app);
app.mount('#app');
