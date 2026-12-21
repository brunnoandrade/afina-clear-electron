import * as system from './system'
import * as performance from './performance'
import * as startup from './startup'
import * as cleanup from './cleanup'
import * as storage from './storage'
import * as dev from './dev'
import * as apps from './apps'
import * as projects from './projects'
import * as maintenance from './maintenance'
import * as tweaks from './tweaks'
import * as games from './games'
import * as network from './network'
import * as power from './power'
import * as alerts from './alerts'
import * as containers from './containers'
import * as browsers from './browsers'
import * as duplicates from './duplicates'
import * as updates from './updates'
import * as report from './report'
import * as history from './history'
import * as theme from './theme'
import * as permissions from './permissions'
// canal: [função, recebe o evento]
export default {
  'permissions.open': [permissions.open],
  'theme.get': [theme.get],
  'theme.set': [theme.set],
  'system.overview': [system.overview],
  'system.metrics': [system.metrics],
  'system.kill': [system.kill],
  'system.history': [history.list],
  'performance.memory': [performance.memoryByApp],
  'performance.quit': [performance.quitApp],
  'performance.ports': [performance.ports],
  'performance.services': [performance.services],
  'performance.setService': [performance.setService],
  'network.info': [network.info],
  'network.ping': [network.ping],
  'network.speed': [network.speed],
  'network.dns': [network.benchmarkDns],
  'network.setDns': [network.setDns],
  'network.usage': [network.usage],
  'network.restartWifi': [network.restartWifi],
  'network.diagnose': [network.diagnose],
  'power.info': [power.info],
  'power.setLowPower': [power.setLowPower],
  'power.energy': [power.energy],
  'alerts.get': [alerts.get],
  'alerts.set': [alerts.set],
  'alerts.test': [() => alerts.test(() => require('electron').BrowserWindow.getAllWindows()[0]?.show())],
  'docker.status': [containers.status],
  'docker.stop': [containers.stop],
  'docker.stopAll': [containers.stopAll],
  'docker.quit': [containers.quitDesktop],
  'docker.open': [containers.openDesktop],
  'browsers.list': [browsers.list],
  'browsers.clean': [browsers.clean],
  'duplicates.scan': [duplicates.scan],
  'duplicates.clean': [duplicates.clean],
  'duplicates.reveal': [duplicates.reveal],
  'updates.check': [updates.check],
  'updates.brew': [updates.upgradeBrew],
  'updates.npm': [updates.upgradeNpm],
  'updates.macos': [updates.openSoftwareUpdate],
  'report.save': [report.save, true],
  'startup.btm': [startup.loginItems],
  'tweaks.restoreAll': [tweaks.restoreAll],
  'startup.list': [startup.list],
  'startup.set': [startup.set],
  'startup.loginItems': [startup.openLoginItems],
  'cleanup.scan': [cleanup.scan],
  'cleanup.trash': [cleanup.trashMany],
  'storage.scan': [storage.scan],
  'storage.reveal': [storage.reveal],
  'storage.trash': [storage.trashMany],
  'dev.list': [dev.list],
  'dev.run': [dev.execute],
  'apps.list': [apps.list],
  'apps.inspect': [apps.inspect],
  'apps.uninstall': [apps.uninstall],
  'projects.folders': [projects.folders],
  'projects.addFolder': [projects.addFolder, true],
  'projects.removeFolder': [projects.removeFolder],
  'projects.scan': [projects.scan],
  'projects.clean': [projects.clean],
  'projects.stop': [projects.stop],
  'maintenance.list': [maintenance.list],
  'maintenance.run': [maintenance.execute],
  'tweaks.list': [tweaks.list],
  'tweaks.set': [tweaks.set],
  'games.list': [games.load],
  'games.apps': [games.runningApps],
  'games.add': [games.add, true],
  'games.update': [games.update],
  'games.remove': [games.remove],
  'games.play': [games.play],
  'games.restore': [games.restore],
}
