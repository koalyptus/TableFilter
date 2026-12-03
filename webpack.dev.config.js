const webpackConfig = require('./webpack.config.js');

module.exports = {
    mode: 'development',
    cache: true,
    entry: webpackConfig.entry,
    output: webpackConfig.output,
    resolve: webpackConfig.resolve,
    module: webpackConfig.module,
    devtool: 'source-map',
    plugins: [],
    devServer: {
        port: 8080,
        host: '0.0.0.0',
        devMiddleware: {
            publicPath: '/dist'
        },
        hot: true
    }
};
