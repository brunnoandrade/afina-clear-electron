const system = require('./system')
const performance = require('./performance')
const startup = require('./startup')
const cleanup = require('./cleanup')
const storage = require('./storage')
const dev = require('./dev')
const apps = require('./apps')
const projects = require('./projects')
const maintenance = require('./maintenance')
const tweaks = require('./tweaks')
const games = require('./games')
const network = require('./network')
const power = require('./power')
const alerts = require('./alerts')
const containers = require('./containers')
const browsers = require('./browsers')
const duplicates = require('./duplicates')
const updates = require('./updates')
const report = require('./report')
const history = require('./history')

// canal: [função, recebe o evento]
module.exports = {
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
  'cleanup.trash': [cleanup.trash],
  'storage.scan': [storage.scan],
  'storage.reveal': [storage.reveal],
  'storage.trash': [storage.trash],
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
