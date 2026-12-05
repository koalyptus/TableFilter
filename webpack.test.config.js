const webpackConfig = require('./webpack.config.js');
const path = require('path');
const {CleanWebpackPlugin} = require('clean-webpack-plugin');

const placeholderLoader = path.join(
    __dirname, 'scripts/loaders/placeholder-loader.js');

module.exports = {
    mode: 'development',
    cache: true,
    entry: webpackConfig.entry,
    output: webpackConfig.output,
    resolve: webpackConfig.resolve,
    module: {
        rules: [
            {
                test: /\.js$/,
                include: path.join(__dirname, 'src'),
                use: [
                    {
                        loader: 'babel-loader',
                        options: {
                            compact: false,
                            presets: ['@babel/env']
                        }
                    },
                    placeholderLoader
                ]
            }
        ]
    },
    devtool: 'source-map',
    plugins: [
        new CleanWebpackPlugin({
            cleanOnceBeforeBuildPatterns: [path.join(process.cwd(), 'dist')]
        })
    ]
};
