const path = require('path');
const {CleanWebpackPlugin} = require('clean-webpack-plugin');
const TerserPlugin = require('terser-webpack-plugin');
const webpack = require('webpack');
const fs = require('fs');
const pkg = JSON.parse(
    fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'));

const placeholderLoader = path.join(
    __dirname, 'scripts/loaders/placeholder-loader.js');

module.exports = {
    mode: 'production',
    // The legacy browser <script> artifact keeps an ES5 runtime.
    target: ['web', 'es5'],
    cache: true,
    entry: {
        'main': path.join(__dirname, '/src/tablefilter.js')
    },
    output: {
        path: path.join(__dirname, '/dist/tablefilter'),
        filename: 'tablefilter.js',
        chunkFilename: 'tf-[name]-[chunkhash].js',
        libraryTarget: 'umd',
        publicPath: ''
    },
    resolve: {
        extensions: ['.js'],
        alias: {
            sortabletable: '../../../libs/sortabletable.js'
        }
    },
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
            }, {
                // DOMPurify (used by the leaf components via src/sanitize.js)
                // ships ES6. webpack builds a context over all of src/ for the
                // dynamic `require` in TableFilter.loadExtension(), which drags
                // it into the legacy bundle, so it must be transpiled to ES5
                // for Terser.
                test: /[\\/]node_modules[\\/]dompurify[\\/].*\.m?js$/,
                use: {
                    loader: 'babel-loader',
                    options: {
                        compact: false,
                        presets: ['@babel/env']
                    }
                }
            }
        ]
    },
    // devtool: 'source-map',
    optimization: {
        minimizer: [
            new TerserPlugin({
                // sourceMap: true,
                extractComments: false,
                terserOptions: {
                    format: {
                        beautify: false,
                        comments: /^\**!|@preserve|@license|@cc_on/i
                    },
                    keep_fnames: true
                }
            })
        ]
    },
    plugins: [
        new CleanWebpackPlugin({
            cleanOnceBeforeBuildPatterns: [path.join(process.cwd(), 'dist')]
        }),
        new webpack.optimize.AggressiveMergingPlugin(),
        new webpack.optimize.MinChunkSizePlugin({
            minChunkSize: 10000
        }),
        new webpack.BannerPlugin({
            banner: '/** \n' +
            ' *\t '+pkg.name+' v'+pkg.version+' by '+pkg.author.name+'\n' +
            ' *\t build date: '+ new Date().toISOString() +' \n' +
            ' *\t MIT License  \n' +
            ' */ \n',
            raw: true
        })
    ]
};
